import { randomUUID } from 'crypto'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { cutOut } from './cutOut.js'
import sharp from 'sharp'

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY
const BUCKET = process.env.R2_BUCKET
const PUBLIC_URL = process.env.R2_PUBLIC_URL // e.g. https://pub-xxxx.r2.dev, no trailing slash

export const isR2Configured = Boolean(ACCOUNT_ID && ACCESS_KEY_ID && SECRET_ACCESS_KEY && BUCKET && PUBLIC_URL)

const client = isR2Configured
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: ACCESS_KEY_ID!, secretAccessKey: SECRET_ACCESS_KEY! },
    })
  : null

// Same brand canvas + fixed size set as scripts/migrate_product_images.cjs —
// an admin-panel upload needs to produce the exact same derivatives the bulk
// migration does, since every display site (ProductCard, gallery, emails...)
// just appends one of these `-{w}x{h}.jpg` suffixes to whatever base path a
// product's images/imagesByColor stores, local or R2-hosted alike.
const BG = '#151412'
const SIZES: [number, number][] = [
  [400, 500],
  [600, 750],
  [900, 1200],
  [1400, 1750],
  [200, 240],
  [180, 210],
  [112, 140],
  [96, 120],
]

// Takes one raw uploaded photo (expected to already have a transparent
// background, the same Printful "transparent mockup" export the bulk
// migration used), renders it into every fixed size the site needs, and
// uploads each to R2. Returns the base path to store on the product —
// `productImage()` on both the frontend and in email.ts appends the size
// suffix, so this looks exactly like any locally-committed image path to
// everything downstream, just served from R2 instead of this server.
export async function uploadProductImage(buffer: Buffer): Promise<string> {
  if (!client || !BUCKET || !PUBLIC_URL) {
    throw new Error('R2 is not configured.')
  }
  const id = randomUUID()

  // Decode + flatten + cap to a sane working size ONCE, up front — a raw
  // phone photo can be 4000px+ on a side, and re-decoding/re-processing that
  // from scratch for all 8 target sizes, in parallel, on this free-tier
  // instance's single CPU core, was enough to peg it hard enough that the
  // *whole server* stopped responding to any request (confirmed: the site
  // and even /api/health went unresponsive right after an admin upload, not
  // just the upload itself). 1750 is the largest dimension any SIZES entry
  // needs, so nothing downstream loses quality versus processing the
  // original directly.
  //
  // .trim() was dropped here for a while (unlike
  // scripts/migrate_product_images.cjs, where every source photo comes from
  // the same Printful mockup generator and is reliably framed identically)
  // because two admin-uploaded photos that were otherwise the same size
  // could still come out cropped to visibly different scales from a pixel
  // or two of noise at the edge. But without it, any upload with real empty
  // margin around the garment (most non-Printful photos — a vendor photo, a
  // differently-exported mockup) renders the garment floating small in the
  // middle of the frame instead of filling it (reported directly — "the
  // photos shrank"). A tolerant threshold (default is 10) ignores that kind
  // of edge noise while still trimming genuine background margin, so real
  // photos get cropped in close like Printful's own exports do.
  const trimmed = await sharp(buffer)
    .trim({ threshold: 30 })
    .resize(1750, 1750, { fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 1 })
    .toBuffer()
  const base = await sharp(trimmed).flatten({ background: BG }).toBuffer()

  // A transparent mockup also gets its outline saved, so the site can put the
  // piece's own backdrop behind it (src/lib/photoCut.ts). The base path says
  // so by itself, which is all the storefront has to go by.
  const outline = await cutOut(trimmed)
  const name = outline ? `${id}-cut` : id

  // The CPU-bound resize+encode step runs sequentially, from the already-
  // shrunk `base` above — that's the part that pegs the single CPU core, and
  // each of these is cheap once it's working from a ≤1750px source rather
  // than the original upload. The R2 PUT for each one, though, is network
  // I/O, not CPU — it doesn't contend for the core the sharp calls do, so
  // those are fired off in parallel and awaited together at the end. First
  // version made *both* steps sequential, which was safe but slow enough
  // (8 serialized network round-trips to R2) to blow past Render's gateway
  // timeout on a large photo and come back as a 502, even though the upload
  // was actually still fine.
  const uploads: Promise<unknown>[] = []
  for (const [w, h] of SIZES) {
    const jpeg = await sharp(base)
      .resize(w, h, { fit: 'contain', background: BG })
      .jpeg({ quality: 82 })
      .toBuffer()
    uploads.push(
      client.send(
        new PutObjectCommand({
          Bucket: BUCKET,
          Key: `uploads/${name}-${w}x${h}.jpg`,
          Body: jpeg,
          ContentType: 'image/jpeg',
        })
      )
    )
  }
  if (outline) {
    uploads.push(
      client.send(new PutObjectCommand({ Bucket: BUCKET, Key: outlineKey(id), Body: outline, ContentType: 'image/webp' }))
    )
  }
  await Promise.all(uploads)
  return `${PUBLIC_URL}/uploads/${name}`
}

// A short product video, stored as it was sent. What it is, is read from the
// file itself: a name or a type can say anything.
export async function uploadProductVideo(buffer: Buffer): Promise<string | null> {
  if (!client || !BUCKET || !PUBLIC_URL) throw new Error('R2 is not configured.')
  const kind =
    buffer.subarray(4, 8).toString('latin1') === 'ftyp' ? 'mp4' : buffer.readUInt32BE(0) === 0x1a45dfa3 ? 'webm' : null
  if (!kind) return null
  const key = `uploads/${randomUUID()}.${kind}`
  await client.send(
    new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: buffer, ContentType: `video/${kind}`, CacheControl: 'public, max-age=31536000, immutable' })
  )
  return `${PUBLIC_URL}/${key}`
}

const outlineKey = (id: string) => `uploads/${id}-outline.webp`

export async function fetchOutline(id: string): Promise<Buffer | null> {
  if (!PUBLIC_URL) return null
  const res = await fetch(`${PUBLIC_URL}/${outlineKey(id)}`, { signal: AbortSignal.timeout(8000) })
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null
}

export function uploadedPhotoUrl(name: string, size: string): string | null {
  return PUBLIC_URL ? `${PUBLIC_URL}/uploads/${name}-${size}.jpg` : null
}

export async function fetchUploadedPhoto(name: string, size: string): Promise<Buffer> {
  const address = uploadedPhotoUrl(name, size)
  if (!address) throw new Error('R2 is not configured.')
  const res = await fetch(address, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`Photo storage answered ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}
