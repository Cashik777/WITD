import { Router } from 'express'
import { productRepository } from '../data/productsDb.js'
import { getLiveAvailability } from '../lib/printfulStock.js'

export const productsRouter = Router()

productsRouter.get('/products', async (_req, res) => {
  const products = await productRepository.findAll()
  res.json({ products })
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
