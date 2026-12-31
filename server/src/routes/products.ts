import { asyncRouter } from '../lib/asyncRouter.js'
import { productRepository } from '../data/productsDb.js'
import { getLiveAvailability } from '../lib/printfulStock.js'
import type { Product } from '../models/Product.js'

export const productsRouter = asyncRouter()

// The storefront only needs to know WHICH color/size pairs exist, never the
// supplier's own variant ids behind them. Those ids are a quarter of the
// whole payload and don't compress, so ?view=storefront sends each one as 1.
//
// Texts in the other languages are a third of what is left, so with ?lang= a
// visitor gets only their own (none for English, which is the main text).
function forStorefront(product: Product, lang?: string) {
  const { providerProductId: _id, providerVariantMappings, translations, ...rest } = product
  const own = translations?.[lang as 'fr' | 'de' | 'es']
  return {
    ...rest,
    translations: lang ? (own ? { [lang]: own } : {}) : translations,
    providerProductId: null,
    providerVariantMappings: Object.fromEntries(
      Object.entries(providerVariantMappings)
        .filter(([, id]) => Boolean(id))
        .map(([key]) => [key, 1])
    ),
  }
}

productsRouter.get('/products', async (req, res) => {
  const products = await productRepository.findAll()
  // 'unlisted' products (early-access drops — see models/Product.ts) never
  // appear in this bulk payload, so they can't be discovered via the shop
  // grid, search, or "related products" — only by their direct /product/:slug
  // URL, served below regardless of visibility.
  const listed = products.filter((p) => p.visibility !== 'unlisted')
  if (req.query.view === 'storefront') {
    // Checkout re-reads price and stock from the database, so a listing that
    // is a minute old can never charge a wrong amount.
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600')
    return res.json({ products: listed.map((p) => forStorefront(p, typeof req.query.lang === 'string' ? req.query.lang : undefined)) })
  }
  res.json({ products: listed })
})

// Deliberately separate from the bulk list above: a direct link to an
// unlisted product (e.g. emailed to the newsletter for early access) must
// still resolve even though the product is excluded from GET /products.
productsRouter.get('/products/by-slug/:slug', async (req, res) => {
  const product = await productRepository.findBySlug(req.params.slug)
  if (!product) return res.status(404).json({ error: 'Product not found.' })
  res.json({ product })
})

// Early-access "drop" landing page support: reachable only by knowing the
// exact collection name (e.g. shared via a newsletter welcome email), same
// obscurity model as the by-slug route above for a single unlisted product.
// Deliberately NOT visibility-filtered — once a drop's products flip to
// 'public', this same link keeps working instead of going stale.
productsRouter.get('/products/by-collection/:collection', async (req, res) => {
  const products = await productRepository.findAll()
  // req.params.collection is already decoded by Express's own router — a
  // second decodeURIComponent() here used to throw a URIError on a
  // malformed segment (e.g. a literal "%25..." that decodes once into an
  // incomplete escape), which crashed the whole process since Express 4
  // never catches a rejection from an async handler (see lib/asyncRouter.ts).
  const collection = req.params.collection
  res.json({ products: products.filter((p) => p.collection === collection) })
})

// Live, cached read-through to Printful's actual supplier stock — see
// printfulStock.ts for why this is one cheap call per garment type rather
// than one per color/size. Always 200s with whatever it has (possibly {}):
// a failed or slow live check must never be the reason a product page
// breaks or a purchase gets blocked — the static providerVariantMappings
// check already covers real availability on its own.
productsRouter.get('/products/:id/availability', async (req, res) => {
  const product = await productRepository.findById(req.params.id)
  if (!product) return res.status(404).json({ error: 'Product not found.' })
  const availability = await getLiveAvailability(product).catch(() => null)
  res.json({ availability: availability ?? {} })
})
