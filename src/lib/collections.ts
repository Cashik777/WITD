import type { Product } from '@/types/product'
import { decorations, garmentSpec } from './garmentSpecs'

// Fabric weight in words. The same number means different things on different
// garments (240 g/m² is a heavy T-shirt and a light hoodie), so each kind has
// its own limits. Weights come from the supplier; a garment whose weight isn't
// published gets no class at all.
export const WEIGHT_CLASSES = ['lightweight', 'midweight', 'heavyweight', 'ultra-heavyweight'] as const
export type WeightClass = (typeof WEIGHT_CLASSES)[number]

// g/m², the highest value that still counts as light, mid and heavy.
const LIMITS: Record<string, [number, number, number]> = {
  'T-Shirts': [160, 200, 260],
  Hoodies: [240, 320, 450],
  Sweatpants: [240, 320, 450],
}

export function weightClass(product: Pick<Product, 'slug' | 'tags' | 'category'>): WeightClass | null {
  const limits = LIMITS[product.category]
  const gsm = garmentSpec(product)?.gsm
  if (!limits || !gsm) return null
  const i = limits.findIndex((limit) => gsm <= limit)
  return WEIGHT_CLASSES[i === -1 ? 3 : i]
}

export interface CuratedCollections {
  essentials: string[]
  signature: string[]
}

// Heavyweight and Embroidered follow from what the garment is. Essentials and
// Signature exist only once somebody fills them in the admin panel. Price
// plays no part in any of them.
export function garmentCollections(product: Product, curated: CuratedCollections): string[] {
  const weight = weightClass(product)
  return [
    ...(curated.essentials.includes(product.slug) ? ['Essentials'] : []),
    ...(curated.signature.includes(product.slug) ? ['Signature'] : []),
    ...(weight === 'heavyweight' || weight === 'ultra-heavyweight' ? ['Heavyweight'] : []),
    ...(decorations(product).includes('embroidery') ? ['Embroidered'] : []),
  ]
}
