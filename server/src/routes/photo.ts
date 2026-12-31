import { existsSync } from 'fs'
import { readFile } from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import { asyncRouter } from '../lib/asyncRouter.js'
import { fetchUploadedPhoto, uploadedPhotoUrl } from '../lib/r2.js'

// Product photos as WebP. The stored JPGs stay the originals; a photo is
// converted the first time somebody asks for it and then kept in memory. For
// uploaded photos this also hides that their storage takes half a second to
// answer, on an address the browser would first have to connect to.
// Photos on a model exist for every color, so of those only the largest one is
// kept, already as WebP (<name>.webp), and the other two are made from it.
const FILE = /^(uploads|products)\/([\w-]+(?:\/[\w-]+)?)-(400x500|600x750|1400x1750)\.webp$/
const UPLOAD = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:-cut)?$/
const OURS = 'public, max-age=86400, stale-while-revalidate=604800'
const KEPT_BYTES = 60 * 1024 * 1024
// The largest one is also what people zoom into.
const QUALITY = { '400x500': 80, '600x750': 82, '1400x1750': 86 }

export function createPhotoRouter(distPath: string) {
  const router = asyncRouter()
  const kept = new Map<string, Buffer>()
  const underway = new Map<string, Promise<Buffer>>()
  let bytes = 0
  // One at a time: converting is the only heavy work this server does, and it
  // must not hold up a checkout.
  let turn: Promise<unknown> = Promise.resolve()

  function keep(key: string, photo: Buffer) {
    kept.set(key, photo)
    bytes += photo.length
    for (const [oldest, buffer] of kept) {
      if (bytes <= KEPT_BYTES) break
      kept.delete(oldest)
      bytes -= buffer.length
    }
  }

  async function make(key: string, source: Promise<Buffer>, size: keyof typeof QUALITY): Promise<Buffer> {
    const original = await source
    const [width, height] = size.split('x').map(Number)
    const converted = turn.then(() => sharp(original).resize(width, height).webp({ quality: QUALITY[size], effort: 2 }).toBuffer())
    turn = converted.catch(() => {})
    const photo = await converted
    keep(key, photo)
    return photo
  }

  router.get(/^\/photo\/(.+)$/, async (req, res) => {
    const key = (req.params as unknown as string[])[0]
    const [, kind, name, size] = FILE.exec(key) ?? []
    const uploaded = kind === 'uploads'
    const file = (end: string) => path.join(distPath, 'products', `${name}${end}`)
    if (!kind || (uploaded ? !UPLOAD.test(name) : !name.includes('/'))) return res.status(404).end()

    const known = kept.get(key)
    // Moved to the end of the line: the first in it is the one to go.
    if (known) {
      kept.delete(key)
      kept.set(key, known)
    }
    try {
      const largest = !uploaded && !known && !existsSync(file(`-${size}.jpg`)) ? file('.webp') : null
      if (largest && size === '1400x1750') {
        res.setHeader('Cache-Control', OURS)
        return res.type('webp').send(await readFile(largest))
      }
      let work = underway.get(key)
      if (!known && !work) {
        const source = uploaded ? fetchUploadedPhoto(name, size) : readFile(largest ?? file(`-${size}.jpg`))
        work = make(key, source, size as keyof typeof QUALITY).finally(() => underway.delete(key))
        underway.set(key, work)
      }
      const photo = known ?? (await work!)
      // A new upload gets a new name; our own files keep theirs when re-shot.
      res.setHeader('Cache-Control', uploaded ? 'public, max-age=31536000, immutable' : OURS)
      res.type('webp').send(photo)
    } catch {
      // Whatever went wrong, the original may still be there.
      const original = uploaded ? uploadedPhotoUrl(name, size) : `/products/${name}-${size}.jpg`
      res.setHeader('Cache-Control', 'no-store')
      if (original) return res.redirect(302, original)
      res.status(404).end()
    }
  })

  return router
}
