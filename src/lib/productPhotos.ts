import type { Product } from '@/types/product'
import { slugify } from '@/lib/catalogUrl'
import { colorSwatch } from '@/lib/colorSwatch'
import WORN from '@/data/wornPhotos.json'

export type PhotoView = 'front' | 'back' | 'detail' | 'worn' | 'wornBack' | 'closeup'

export interface ProductPhoto {
  base: string
  view: PhotoView
  // Set when the photo shows another color than the chosen one; the gallery says so.
  otherColor?: string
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

// Photos on a model (scripts/build_worn_photos.py), or close-ups for the few
// pieces without any (scripts/build_closeups.py). Never part of a card. A color without any borrows those
// of the color closest to it.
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

// Every photo, in the order the product page shows them: the side with the
// artwork first, so the page opens on what the card promised.
export function galleryPhotos(product: Product, color?: string | null): ProductPhoto[] {
  const photos = productPhotos(product, color)
  const lead = cardPhotos(product, color)
  return [...lead, ...photos.slice(lead.length), ...wornPhotos(product, color)]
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
