import type { Product } from '@/types/product'

// A garment's largest/smallest sizes are often only stocked in a subset of
// its colorways — providerVariantMappings (keyed "<color>-<size>", set from
// Printful's real catalog) is the one place that's recorded, since
// `availableSizes` is a flat, color-independent list. Falls back to the
// full list when a product has no mappings at all (e.g. mock-fulfilled),
// so this never makes a product un-orderable just because fulfillment data
// wasn't filled in.
//
// `liveAvailability` (from GET /api/products/:id/availability, see
// server/src/lib/printfulStock.ts) layers the supplier's actual current
// stock on top: a combo can have a perfectly real variant mapping and
// still be temporarily/permanently out of stock. It's optional and only
// ever narrows the result — a missing or still-loading live check means
// "nothing more to say," not "nothing is available."
export function sizesAvailableForColor(
  product: Product,
  color: string | null,
  liveAvailability?: Record<string, boolean> | null
): string[] {
  if (!color) return product.availableSizes
  const hasStaticMap = Object.keys(product.providerVariantMappings).length > 0
  return product.availableSizes.filter((size) => {
    const key = `${color}-${size}`
    if (hasStaticMap && !product.providerVariantMappings[key]) return false
    if (liveAvailability && liveAvailability[key] === false) return false
    return true
  })
}
