// What the owner may say about a piece; set in the admin panel's Content tab.
export type Label = 'founders_choice' | 'signature' | 'featured'

export type FulfillmentProviderName = 'printful' | 'printify' | 'mock'

export interface ProductVariantMapping {
  // Maps a human-readable "color-size" key (e.g. "black-m") to the
  // fulfillment provider's internal variant id. Filled in when the
  // real POD catalog is connected — left as placeholders for now.
  [colorSizeKey: string]: string | number
}

export type MediaKind = 'side' | 'fabric' | 'label' | 'packaging' | 'video'
export interface ProductMedia {
  product: string
  kind: MediaKind
  url: string
}

export interface Product {
  id: string
  slug: string
  name: string
  description: string
  idea?: string // short "the idea behind this piece" editorial blurb
  // Per-language rewrites of description/idea (fr/de/es) — the print on the
  // garment itself is always English (the physical object can't change
  // language), but the storefront's own copy about it can. Falls back to
  // the English description/idea above wherever a language or field is
  // missing — see src/lib/productText.ts.
  translations?: Partial<Record<'fr' | 'de' | 'es', { name?: string; description?: string; idea?: string }>>
  price: number // CAD — the base/display price
  // Browsing-estimate display prices only — Stripe always charges `price`
  // (CAD) regardless of which currency the shopper is viewing (see
  // server/src/routes/checkout.ts). null falls back to `price`.
  priceUSD: number | null
  priceEUR: number | null
  currency: 'CAD' | 'USD' | 'EUR'
  category: string // category slug — see Category type, admin-managed
  collection: string
  images: string[]
  hoverImage?: string
  imagesByColor: Record<string, string[]>
  colors: string[]
  sizes: string[]
  availableSizes: string[] // subset of sizes currently in stock
  materials: string
  fit: string
  careInstructions: string
  sku: string
  tags: string[]
  featured: boolean
  new: boolean
  bestseller: boolean
  availability: 'in_stock' | 'low_stock' | 'sold_out' | 'coming_soon'
  // 'unlisted' is excluded from GET /api/products (shop grid, search, related
  // products) — only reachable by its direct /product/:slug URL. See
  // ProductsContext's getProductBySlugDirect for how the detail page still
  // resolves one of these.
  visibility: 'public' | 'unlisted'

  createdAt?: string
  // Set by the storefront itself (see applyMerchandising), never stored: the
  // piece's artwork is on the back, so cards open on that photo.
  leadsWithBack?: boolean
  // Also set by applyMerchandising: the owner's own mark on this piece.
  label?: Label
  // Heavyweight, Embroidered and the like, see src/lib/collections.ts.
  collections?: string[]

  // Also set by applyMerchandising: views and videos added in Admin > Content.
  media?: ProductMedia[]

  // Fulfillment / POD mapping — never shown to the customer directly.
  fulfillmentProvider: FulfillmentProviderName
  providerProductId: string | null
  providerVariantMappings: ProductVariantMapping
}

// Every group is a list of accepted values; see src/lib/filters.ts for what
// each one is compared with. `color` holds color families, not supplier names.
export interface ProductFilters {
  category: string[]
  theme: string[]
  color: string[]
  size: string[]
  weight: string[]
  price: string[]
  collection: string[]
  availability: string[]
}

export type SortOption = 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'bestselling'
