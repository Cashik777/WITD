import type { Product } from '../models/Product.js'

const API_BASE = 'https://api.printful.com'
const STOCK_TTL_MS = 15 * 60 * 1000 // 15 minutes

// providerVariantMappings only answers "does this color+size variant exist"
// — not "is the blank garment behind it currently in stock at Printful's
// supplier." That second question is what a customer actually needs
// answered before paying for a size that'll fail at fulfillment (see the
// pre-launch audit this was built from: 2 blanks were genuinely out of
// stock, affecting 27 products, found by a one-off script). This does the
// same check live, on a product page visit, instead of only when someone
// remembers to re-run that script.
//
// The one thing that makes checking "live" practical: Printful's catalog
// endpoint (GET /products/{id}) returns in_stock for EVERY color+size of
// that garment in a single call — not one call per variant. Since this
// whole catalog is built from a handful of distinct blanks (one T-shirt,
// one hoodie, a cap, a beanie, sweatpants...), the number of *garment
// types* that ever need a live check is tiny regardless of how many WITD
// designs are printed on them or how much traffic the site gets. Caching
// each garment type's result for a few minutes keeps Printful call volume
// flat as traffic grows, instead of scaling with page views.
const catalogProductIdCache = new Map<string, number>() // product.id -> Printful catalog product_id
const stockCache = new Map<number, { ts: number; map: Record<string, boolean> }>() // catalog product_id -> per "color-size" in_stock

function headers() {
  return {
    Authorization: `Bearer ${process.env.PRINTFUL_API_KEY}`,
    'X-PF-Store-Id': process.env.PRINTFUL_STORE_ID!,
  }
}

async function resolveCatalogProductId(product: Product): Promise<number | null> {
  const cached = catalogProductIdCache.get(product.id)
  if (cached !== undefined) return cached

  const firstSyncVariantId = Object.values(product.providerVariantMappings)[0]
  if (!firstSyncVariantId) return null

  try {
    const res = await fetch(`${API_BASE}/store/variants/${firstSyncVariantId}`, { headers: headers() })
    if (!res.ok) return null
    const data = (await res.json()) as { result: { product: { product_id: number } } }
    const catalogProductId = data.result.product.product_id
    catalogProductIdCache.set(product.id, catalogProductId)
    return catalogProductId
  } catch {
    return null
  }
}

async function getStockMap(catalogProductId: number): Promise<Record<string, boolean> | null> {
  const cached = stockCache.get(catalogProductId)
  if (cached && Date.now() - cached.ts < STOCK_TTL_MS) return cached.map

  try {
    const res = await fetch(`${API_BASE}/products/${catalogProductId}`, {
      headers: { Authorization: `Bearer ${process.env.PRINTFUL_API_KEY}` },
    })
    if (!res.ok) throw new Error(`status ${res.status}`)
    const data = (await res.json()) as {
      result: { variants: { color: string; size: string; in_stock: boolean }[] }
    }
    const map: Record<string, boolean> = {}
    for (const v of data.result.variants) map[`${v.color}-${v.size}`] = v.in_stock
    stockCache.set(catalogProductId, { ts: Date.now(), map })
    return map
  } catch {
    // Printful hiccuped — serve the last known map rather than nothing, if
    // we have one. A few extra minutes of staleness beats disabling every
    // size on the page because one request failed.
    return cached?.map ?? null
  }
}

// Returns { "<color>-<size>": inStock }, covering only the keys this
// product's providerVariantMappings already has — or null when there's
// nothing more to say (not Printful-fulfilled, not configured, or the live
// check itself failed with nothing cached yet). null must never be read as
// "nothing in stock": callers should fall back to the static mapping alone.
export async function getLiveAvailability(product: Product): Promise<Record<string, boolean> | null> {
  if (product.fulfillmentProvider !== 'printful') return null
  if (!process.env.PRINTFUL_API_KEY || !process.env.PRINTFUL_STORE_ID) return null
  if (Object.keys(product.providerVariantMappings).length === 0) return null

  const catalogProductId = await resolveCatalogProductId(product)
  if (catalogProductId === null) return null

  const stockMap = await getStockMap(catalogProductId)
  if (stockMap === null) return null

  const result: Record<string, boolean> = {}
  for (const key of Object.keys(product.providerVariantMappings)) {
    // Unknown key (naming mismatch between our data and Printful's) fails
    // open — the static mapping check already gates real availability;
    // this only ever narrows it further, never widens it.
    result[key] = stockMap[key] ?? true
  }
  return result
}
