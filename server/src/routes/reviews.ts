import { randomUUID } from 'crypto'
import rateLimit from 'express-rate-limit'
import { asyncRouter } from '../lib/asyncRouter.js'
import { rateLimitKey } from '../lib/rateLimit.js'
import { requireAdmin } from '../lib/requireAdmin.js'
import { orderRepository } from '../data/db.js'
import { reviewRepository, type ReviewFit, type ReviewStatus } from '../data/reviewsDb.js'
import type { Order } from '../models/Order.js'

export const reviewsRouter = asyncRouter()

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { code: 'tooMany' },
})

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const FITS: ReviewFit[] = ['small', 'true', 'large']

// Whose order this is, proven by its number and email together. A wrong
// number and a wrong email get the same answer, so nobody can find out here
// who ordered. A refunded or cancelled order never became a piece somebody
// owns, and one that hasn't been sent yet can't be judged.
async function ownedOrder(body: Record<string, unknown> | undefined): Promise<{ order: Order } | { status: number; code: string }> {
  const email = text(body?.email).toLowerCase()
  const order = await orderRepository.findByOrderNumber(text(body?.orderNumber))
  if (!order || !email || order.customer.email?.trim().toLowerCase() !== email || order.paymentStatus !== 'paid') {
    return { status: 404, code: 'notFound' }
  }
  if (!['shipped', 'delivered'].includes(order.fulfillmentStatus)) return { status: 409, code: 'tooEarly' }
  return { order }
}

// The pieces of an order that can still be reviewed.
reviewsRouter.post('/reviews/order', limiter, async (req, res) => {
  const found = await ownedOrder(req.body)
  if (!('order' in found)) return res.status(found.status).json({ code: found.code })
  const done = new Set(await reviewRepository.reviewed(found.order.id))
  const pieces = new Map(found.order.items.map((i) => [i.productId, { productId: i.productId, name: i.name, reviewed: done.has(i.productId) }]))
  res.json({ pieces: [...pieces.values()] })
})

reviewsRouter.post('/reviews', limiter, async (req, res) => {
  const found = await ownedOrder(req.body)
  if (!('order' in found)) return res.status(found.status).json({ code: found.code })
  const item = found.order.items.find((i) => i.productId === req.body.productId)
  if (!item) return res.status(404).json({ code: 'notFound' })

  const author = text(req.body.author)
  const body = text(req.body.body)
  const rating = req.body.rating
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ code: 'rating' })
  if (author.length < 2 || author.length > 40) return res.status(400).json({ code: 'author' })
  if (body.length < 10 || body.length > 2000) return res.status(400).json({ code: 'body' })

  const added = await reviewRepository.add({
    id: randomUUID(),
    orderId: found.order.id,
    productId: item.productId,
    author,
    rating,
    fit: FITS.find((f) => f === req.body.fit) ?? null,
    body,
    size: item.size,
    color: item.color,
    status: 'pending',
    createdAt: new Date().toISOString(),
  })
  if (!added) return res.status(409).json({ code: 'already' })
  res.status(201).json({ ok: true })
})

// Never says which order or whose email a review belongs to.
reviewsRouter.get('/reviews/:productId', async (req, res) => {
  const reviews = await reviewRepository.approved(req.params.productId)
  res.set('Cache-Control', 'public, max-age=60')
  res.json({
    reviews: reviews.map(({ id, author, rating, fit, body, size, color, createdAt }) => ({ id, author, rating, fit, body, size, color, createdAt })),
  })
})

const STATUSES: ReviewStatus[] = ['pending', 'approved', 'hidden']

reviewsRouter.get('/admin/reviews', requireAdmin, async (_req, res) => {
  const [reviews, orders] = await Promise.all([reviewRepository.all(), orderRepository.findAll()])
  const numbers = new Map(orders.map((o) => [o.id, o.orderNumber]))
  res.json({ reviews: reviews.map((r) => ({ ...r, orderNumber: numbers.get(r.orderId) ?? null })) })
})

reviewsRouter.patch('/admin/reviews/:id', requireAdmin, async (req, res) => {
  const status = STATUSES.find((s) => s === req.body?.status)
  if (!status) return res.status(400).json({ error: 'Unknown status.' })
  if (!(await reviewRepository.setStatus(req.params.id, status))) return res.status(404).json({ error: 'Review not found.' })
  res.json({ ok: true })
})

reviewsRouter.delete('/admin/reviews/:id', requireAdmin, async (req, res) => {
  if (!(await reviewRepository.remove(req.params.id))) return res.status(404).json({ error: 'Review not found.' })
  res.json({ ok: true })
})
