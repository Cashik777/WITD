import type { Product } from '@/types/product'

// A garment's largest/smallest sizes are often only stocked in a subset of
// its colorways — providerVariantMappings (keyed "<color>-<size>", set from
// Printful's real catalog) is the one place that's recorded, since
// `availableSizes` is a flat, color-independent list. Falls back to the
// full list when a product has no mappings at all (e.g. mock-fulfilled),
// so this never makes a product un-orderable just because fulfillment data
// wasn't filled in.
export function sizesAvailableForColor(product: Product, color: string | null): string[] {
  if (!color || Object.keys(product.providerVariantMappings).length === 0) return product.availableSizes
  return product.availableSizes.filter((size) => Boolean(product.providerVariantMappings[`${color}-${size}`]))
}
