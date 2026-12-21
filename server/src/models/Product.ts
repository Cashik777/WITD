export type FulfillmentProviderName = 'printful' | 'printify' | 'mock'

export interface ProductVariantMapping {
  [colorSizeKey: string]: string
}

// The single source of truth for how a color+size pair is looked up in
// providerVariantMappings — the admin form and every FulfillmentProvider
// must build/read this key the same way.
export function variantKey(color: string, size: string): string {
  return `${color}-${size}`
}

export interface Product {
  id: string
  slug: string
  name: string
  description: string
  idea?: string
  // Per-language rewrites of description/idea (fr/de/es) — the print on the
  // garment is always English; the storefront's own copy about it doesn't
  // have to be. Missing language/field falls back to the English above.
  translations?: Partial<Record<'fr' | 'de' | 'es', { name?: string; description?: string; idea?: string }>>
  price: number // CAD — the base/display price
  // Browsing-estimate display prices only — Stripe always charges `price`
  // (CAD) regardless of which currency the shopper is viewing (see
  // routes/checkout.ts). null falls back to a straight read of `price`.
  priceUSD: number | null
  priceEUR: number | null
  currency: 'CAD' | 'USD' | 'EUR'
  category: string // category slug, see models/Category.ts — admin-managed, not a fixed enum
  collection: string
  images: string[]
  hoverImage?: string
  imagesByColor: Record<string, string[]>
  colors: string[]
  sizes: string[]
  availableSizes: string[]
  materials: string
  fit: string
  careInstructions: string
  sku: string
  tags: string[]
  featured: boolean
  new: boolean
  bestseller: boolean
  availability: 'in_stock' | 'low_stock' | 'sold_out' | 'coming_soon'
  // 'unlisted' never appears in /api/products, the shop grid, search, or
  // "related products" — reachable only by its direct /product/:slug URL
  // (checkout validates against the repository directly, so purchasing one
  // this way already works unchanged). For an early-access drop: create it
  // unlisted, email the link to the newsletter, flip it to 'public' a few
  // days later when it opens to everyone. Admins see and manage it either
  // way — the admin panel never filters by visibility.
  visibility: 'public' | 'unlisted'
  fulfillmentProvider: FulfillmentProviderName
  providerProductId: string | null
  providerVariantMappings: ProductVariantMapping
  createdAt: string
  updatedAt: string
}
