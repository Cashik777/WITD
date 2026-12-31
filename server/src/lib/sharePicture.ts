import { readFileSync } from 'fs'
import { readFile } from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import type { Product } from '../models/Product.js'
import type { Merchandising } from './merchandising.js'

// Pictures for sharing a quiz result: the card a social network shows under a
// link, and the bare garment the storefront builds a story picture from.

// The same photo the piece's card in the shop leads with.
export function leadPhoto(product: Product, { backFirst }: Pick<Merchandising, 'backFirst'>): string | undefined {
  const photos = (product.colors?.[0] && product.imagesByColor?.[product.colors[0]]) || product.images
  return backFirst.includes(product.slug) ? (photos[1] ?? photos[0]) : photos[0]
}

// Photos live either in the built site or in our photo storage, nowhere else.
async function load(address: string, distPath: string): Promise<Buffer> {
  if (/^https:\/\/[a-z0-9-]+\.r2\.dev\/uploads\/[\w.-]+$/.test(address)) {
    const res = await fetch(address, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new Error(`Photo storage answered ${res.status}`)
    return Buffer.from(await res.arrayBuffer())
  }
  if (!/^\/(products|assets)(\/[\w-][\w.-]*)+$/.test(address)) throw new Error('Not one of our photos')
  return readFile(path.join(distPath, address))
}

// Which outline belongs to a photo from before uploads saved their own. Same
// list and same code as src/lib/photoCut.ts; Vite copies the list into the build.
let outlines: Map<string, string> | undefined
export function outlineAddress(base: string, distPath: string): string | undefined {
  if (base.endsWith('-cut')) return base.replace(/-cut$/, '-outline.webp')
  if (!outlines) {
    outlines = new Map()
    try {
      const cuts = JSON.parse(readFileSync(path.join(distPath, 'seo/photo-cuts.json'), 'utf8')) as Record<string, string>
      for (const [outline, codes] of Object.entries(cuts)) {
        for (const code of codes.match(/.{8}/g) ?? []) outlines.set(code, outline)
      }
    } catch {
      /* a build without the list: photos keep their own background */
    }
  }
  let h = 0x811c9dc5
  for (let i = 0; i < base.length; i++) h = Math.imul(h ^ base.charCodeAt(i), 0x01000193)
  const outline = outlines.get((h >>> 0).toString(16).padStart(8, '0'))
  return outline && `/assets/cuts/${outline}.webp`
}

// The garment alone, on nothing.
export async function garmentPicture(base: string, distPath: string, width = 1000): Promise<Buffer> {
  const height = width * 1.25
  // The smallest photo that is large enough: a link's picture has to be quick.
  const photo = sharp(await load(`${base}-${width > 600 ? '1400x1750' : '600x750'}.jpg`, distPath)).resize(width, height)
  const address = outlineAddress(base, distPath)
  const outline = address && (await load(address, distPath).catch(() => null))
  if (!outline) return photo.webp({ quality: 82 }).toBuffer()
  const alpha = await sharp(outline).resize(width, height).ensureAlpha().extractChannel(3).raw().toBuffer()
  return sharp(await photo.removeAlpha().raw().toBuffer(), { raw: { width, height, channels: 3 } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .webp({ quality: 82, alphaQuality: 90 })
    .toBuffer()
}

const CARD = { width: 1200, height: 630 }
// The mark's lines, as in src/components/QuizMark.tsx.
const MARK = [
  ['M12 30H288M151 30V69', '#3f48cb'],
  ['M12 30L101 118L151 69L200 118L288 30', '#ec1c24'],
  ['M107 123H194L150 162Z', '#6bff00'],
]

// No words on it: networks print the title next to it, in the right language.
export async function linkCard(base: string, distPath: string): Promise<Buffer> {
  const width = 456
  const height = 570
  const garment = await garmentPicture(base, distPath, width)
  // A thin light along the edge, or black cloth would sink into the dark.
  const edge = await sharp(garment).ensureAlpha().extractChannel(3).raw().toBuffer()
  const alpha = await sharp(edge, { raw: { width, height, channels: 1 } }).blur(1.6).linear(0.6, 0).extractChannel(0).raw().toBuffer()
  const light = await sharp({ create: { width, height, channels: 3, background: '#f4f2ec' } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer()
  const backdrop = `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.width}" height="${CARD.height}">
    <defs><radialGradient id="g" cx="68%" cy="50%" r="62%"><stop offset="0" stop-color="#3a3733"/><stop offset=".55" stop-color="#23211f"/><stop offset="1" stop-color="#0f0f0d"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <g transform="translate(96 208) scale(1.3)" fill="none" stroke-width="7" stroke-linejoin="round">
      ${MARK.map(([d, color]) => `<path d="${d}" stroke="${color}"/>`).join('')}<circle cx="150.5" cy="103" r="6" fill="#f4f2ec"/>
    </g></svg>`
  const place = { left: 630, top: 30 }
  return sharp(Buffer.from(backdrop))
    .composite([
      { input: light, ...place },
      { input: garment, ...place },
    ])
    .flatten()
    .jpeg({ quality: 86 })
    .toBuffer()
}
