import { photoCut } from './photoCut'
import { cardPhotos } from './productPhotos'
import { productFractal } from './fractal'
import type { Product } from '@/types/product'

const SITE = 'https://wakeinthedream.com'
// On a local copy a link would lead nowhere for anyone else.
const isLocal = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(window.location.hostname)
export const shareOrigin = isLocal ? SITE : window.location.origin

const WIDTH = 1080
// Story, portrait post, square post. `chest` is where the garment's middle
// stands, `garment` how tall it is, and the rest are the baselines of the words.
export const SHARE_FORMATS = {
  story: { height: 1920, mark: 215, markScale: 0.7, chest: 860, garment: 960, lead: 1408, name: 1545, nameSize: 156, as: 1646, last: 1732 },
  portrait: { height: 1350, mark: 40, markScale: 0.5, chest: 530, garment: 800, lead: 1000, name: 1122, nameSize: 132, as: 1204, last: 1284 },
  square: { height: 1080, mark: 28, markScale: 0.42, chest: 420, garment: 640, lead: 798, name: 902, nameSize: 112, as: 970, last: 1034 },
} as const
export type ShareFormat = keyof typeof SHARE_FORMATS

function picture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Picture did not load'))
    img.src = src
  })
}

// Largest size at which the text still fits the width.
function fitted(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, from: number, room: number) {
  let px = from
  do ctx.font = font(px)
  while (ctx.measureText(text).width > room && (px -= 4) > 20)
}

const MARK: [string, string][] = [
  ['M12 30H288M151 30V69', '#3f48cb'],
  ['M12 30L101 118L151 69L200 118L288 30', '#ec1c24'],
  ['M107 123H194L150 162Z', '#6bff00'],
]

export interface StoryText {
  // The idea and what it is worn on.
  lead: string
  // The result said by the person who got it: "I am free."
  name: string
  line: string
}

// The result as a picture for a story or a post. Drawn here and not on the
// server, because the browser already has the site's fonts and language. Words
// keep clear of the top and bottom, where apps put their own buttons.
export async function sharePicture(product: Product, text: StoryText, format: ShareFormat = 'story'): Promise<Blob> {
  const at = SHARE_FORMATS[format]
  const HEIGHT = at.height
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')!
  const art = productFractal(product)['--art'].slice(5, -2).replace('svg xmlns', `svg width='1836' height='1836' xmlns`)
  const [garment, lines] = await Promise.all([
    picture(`/api/share/${encodeURIComponent(product.slug)}/garment.webp`),
    picture(art).catch(() => null),
    document.fonts?.load('400 170px Fraunces', text.name).catch(() => null),
    document.fonts?.load('400 40px "Space Grotesk"', text.lead).catch(() => null),
  ])

  const middle = WIDTH / 2
  const chest = at.chest
  ctx.fillStyle = '#0b0b0a'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  const glow = ctx.createRadialGradient(middle, chest, 0, middle, chest, 980)
  glow.addColorStop(0, '#34312d')
  glow.addColorStop(0.5, '#23211f')
  glow.addColorStop(1, '#0b0b0a')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  if (lines) ctx.drawImage(lines, middle - 918, chest - 918, 1836, 1836)
  const fadeFrom = at.lead - 308
  const fade = ctx.createLinearGradient(0, fadeFrom, 0, at.lead + 12)
  fade.addColorStop(0, 'rgba(11,11,10,0)')
  fade.addColorStop(1, '#0b0b0a')
  ctx.fillStyle = fade
  ctx.fillRect(0, fadeFrom, WIDTH, HEIGHT - fadeFrom)

  const h = at.garment
  const w = h * 0.8
  ctx.save()
  // A photo without an outline keeps its own background, so no light around it.
  if (photoCut(cardPhotos(product)[0]?.base).style) {
    ctx.shadowColor = 'rgba(244,242,236,.35)'
    ctx.shadowBlur = 26
  }
  ctx.drawImage(garment, middle - w / 2, chest - h / 2 + 10, w, h)
  ctx.restore()

  ctx.save()
  ctx.translate(middle - 150 * at.markScale, at.mark)
  ctx.scale(at.markScale, at.markScale)
  ctx.lineWidth = 7
  ctx.lineJoin = 'round'
  for (const [d, color] of MARK) {
    ctx.strokeStyle = color
    ctx.stroke(new Path2D(d))
  }
  ctx.fillStyle = '#f4f2ec'
  ctx.fill(new Path2D('M144.5 103a6 6 0 1 0 12 0a6 6 0 1 0 -12 0'))
  ctx.restore()

  const room = WIDTH - 140
  const sans = (px: number) => `400 ${px}px "Space Grotesk", sans-serif`
  const serif = (px: number) => `400 ${px}px Fraunces, serif`
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(244,242,236,.75)'
  fitted(ctx, text.lead, sans, 38, room)
  ctx.fillText(text.lead, middle, at.lead)
  ctx.fillStyle = '#f4f2ec'
  fitted(ctx, text.name, serif, at.nameSize, room)
  ctx.fillText(text.name, middle, at.name)
  ctx.fillStyle = 'rgba(244,242,236,.8)'
  fitted(ctx, text.line, serif, 50, room)
  ctx.fillText(text.line, middle, at.as)
  const last = 'WAKE IN THE DREAM   wakeinthedream.com'
  fitted(ctx, last, sans, 34, room)
  ctx.fillText(last, middle, at.last)

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/jpeg', 0.9)
  )
}
