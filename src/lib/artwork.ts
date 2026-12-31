import type { Product } from '@/types/product'
import { cardPhotos, type ProductPhoto } from './productPhotos'
import ARTWORK from '@/data/artwork.json'
import PRINTED from '@/data/printedWords.json'

// The prints themselves, without the garment (scripts/build_artwork.py): small
// web pictures, never the files a piece is printed from.
export function artworkFiles(product: Product): ProductPhoto[] {
  const sides = Object.keys((ARTWORK as Record<string, object>)[product.slug] ?? {}) as ('front' | 'back')[]
  const lead = cardPhotos(product)[0]?.view
  return sides
    .sort((a, b) => Number(b === lead) - Number(a === lead))
    .map((view) => ({
      base: `/assets/artwork/${product.slug}-${view}`,
      view,
      file: `/assets/artwork/${product.slug}-${view}.webp`,
      words: (PRINTED as Record<string, Partial<Record<'front' | 'back', string>>>)[product.slug]?.[view],
    }))
}
