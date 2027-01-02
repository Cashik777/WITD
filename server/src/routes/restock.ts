import rateLimit from 'express-rate-limit'
import { asyncRouter } from '../lib/asyncRouter.js'
import { rateLimitKey } from '../lib/rateLimit.js'
import { productRepository } from '../data/productsDb.js'
import { restockRepository } from '../data/restockDb.js'

export const restockRouter = asyncRouter()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { code: 'tooMany' },
})

// "Notify me" on a sold-out piece.
restockRouter.post('/restock', limiter, async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (email.length > 254 || !EMAIL_RE.test(email)) return res.status(400).json({ code: 'badEmail' })
  const product = await productRepository.findById(String(req.body?.productId ?? ''))
  if (!product || product.availability !== 'sold_out') return res.status(404).json({ code: 'notFound' })
  const locale = ['fr', 'de', 'es'].includes(req.body?.locale) ? req.body.locale : 'en'
  await restockRepository.add({ productId: product.id, email, locale })
  res.status(201).json({ ok: true })
})
