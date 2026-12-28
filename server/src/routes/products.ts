import { asyncRouter } from '../lib/asyncRouter.js'
import { productRepository } from '../data/productsDb.js'
import { getLiveAvailability } from '../lib/printfulStock.js'

export const productsRouter = asyncRouter()

productsRouter.get('/products', async (_req, res) => {
  const products = await productRepository.findAll()
  // 'unlisted' products (early-access drops — see models/Product.ts) never
  // appear in this bulk payload, so they can't be discovered via the shop
  // grid, search, or "related products" — only by their direct /product/:slug
  // URL, served below regardless of visibility.
  res.json({ products: products.filter((p) => p.visibility !== 'unlisted') })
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
