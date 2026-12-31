import type { MediaKind, Product } from '@/types/product'
import { slugify } from '@/lib/catalogUrl'
import { colorSwatch } from '@/lib/colorSwatch'
import WORN from '@/data/wornPhotos.json'

export type PhotoView = 'front' | 'back' | 'detail' | 'worn' | 'wornBack' | 'closeup' | MediaKind

export interface ProductPhoto {
  base: string
  view: PhotoView
  // Set when the photo shows another color than the chosen one; the gallery says so.
  otherColor?: string
  // What a print says, for those who can't see it.
  words?: string
  // A single file shown as it is, instead of the ready-made photo sizes.
  file?: string
  // A film of the piece. `base` is then the photo that stands in until it plays.
  video?: string
}

// Photos are stored in shooting order: front, back, then close-ups. The one
// exception is listed here, because calling a second front view "Back" would
// be wrong.
const SECOND_IS_DETAIL = new Set(['cuffed-beanie'])

export function productPhotos(product: Product, color?: string | null): ProductPhoto[] {
  const bases = (color && product.imagesByColor[color]) || product.images
  return bases.map((base, i) => ({
    base,
    view: i === 0 ? 'front' : i === 1 && !SECOND_IS_DETAIL.has(product.slug) ? 'back' : 'detail',
  }))
}

const rgb = (color: string) => {
  const hex = [colorSwatch[color] ?? '#808080'].flat()[0]
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}
const difference = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]))

// Photos on a model (scripts/build_worn_photos.py), then close-ups for the few
// pieces that have them (scripts/build_closeups.py). Never part of a card. A
// color without any borrows those of the color closest to it.
function wornPhotos({ slug, colors }: Product, color?: string | null): ProductPhoto[] {
  const byColor = (WORN as Record<string, Record<string, { n: number; view: string }[]>>)[slug]
  if (!byColor || !color) return []
  const shown = colors.filter((c) => byColor[slugify(c)]).sort((a, b) => difference(a, color) - difference(b, color))
  const from = shown.includes(color) ? color : shown[0]
  if (!from) return []
  return byColor[slugify(from)].map(({ n, view }) => ({
    base: `/products/${slug}/${slugify(from)}-${view === 'closeup' ? 'closeup' : 'worn'}-${n}`,
    view: view === 'closeup' ? 'closeup' : view === 'back' ? 'wornBack' : 'worn',
    ...(from !== color && { otherColor: from }),
  }))
}

// Views the owner added in Admin > Content. The video comes last, so a page
// always opens on the garment itself.
function addedMedia({ media = [] }: Product, poster: string | undefined): ProductPhoto[] {
  return [...media]
    .sort((a, b) => Number(a.kind === 'video') - Number(b.kind === 'video'))
    .flatMap(({ kind, url }): ProductPhoto[] => (kind !== 'video' ? [{ base: url, view: kind }] : poster ? [{ base: poster, view: kind, video: url }] : []))
}

// Every photo, in the order the product page shows them: the side with the
// artwork first, so the page opens on what the card promised.
export function galleryPhotos(product: Product, color?: string | null): ProductPhoto[] {
  const photos = productPhotos(product, color)
  const lead = cardPhotos(product, color)
  return [...lead, ...photos.slice(lead.length), ...wornPhotos(product, color), ...addedMedia(product, lead[0]?.base)]
}

// Where the shot someone is looking at is found among another color's photos:
// the same view, and the same one of them. The first photo if there is none.
export function sameShot(from: ProductPhoto[], index: number, to: ProductPhoto[]): number {
  const view = from[index]?.view
  const places = to.flatMap((p, i) => (p.view === view ? [i] : []))
  return places[from.slice(0, index).filter((p) => p.view === view).length] ?? 0
}

// The photo that shows the artwork itself, for "View artwork": the side the
// piece leads with. None for pieces that only carry the small logo.
export function artworkPhoto(product: Product, color?: string | null): ProductPhoto | undefined {
  if (!['T-Shirts', 'Hoodies'].includes(product.category)) return undefined
  return cardPhotos(product, color)[0]
}

// The two photos a product card shows, lead photo first. Pieces whose artwork
// is on the back lead with the back (see "backFirst" in the admin panel's
// Homepage tab); a plain chest logo says nothing about them.
export function cardPhotos(product: Product, color?: string | null): ProductPhoto[] {
  const [first, second] = productPhotos(product, color)
  if (!first) return []
  if (!second) return [first]
  return product.leadsWithBack && second.view === 'back' ? [second, first] : [first, second]
}
