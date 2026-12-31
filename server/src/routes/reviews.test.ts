import express from 'express'
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order } from '../models/Order.js'

const orders = new Map<string, Partial<Order>>()
vi.mock('../data/db.js', () => ({
  orderRepository: { findByOrderNumber: async (n: string) => orders.get(n.toUpperCase()) ?? null, findAll: async () => [...orders.values()] },
}))
let admin = false
vi.mock('../lib/requireAdmin.js', () => ({
  requireAdmin: (_req: express.Request, res: express.Response, next: express.NextFunction) => (admin ? next() : res.status(401).end()),
}))
let caller = 0
vi.mock('../lib/rateLimit.js', () => ({ rateLimitKey: () => String(caller) }))
const { reviewsRouter } = await import('./reviews.js')
const app = express().use(express.json()).use('/api', reviewsRouter)

const item = { productId: 'p1', name: 'Tee', size: 'M', color: 'Black', quantity: 1, unitPrice: 58 }
const order = (n: string, more: Partial<Order> = {}) =>
  orders.set(n, { id: `id-${n}`, orderNumber: n, customer: { email: 'Buyer@example.com' }, paymentStatus: 'paid', fulfillmentStatus: 'shipped', items: [item], ...more })
const review = (orderNumber: string, more: object = {}) =>
  request(app)
    .post('/api/reviews')
    .send({ orderNumber, email: 'buyer@example.com', productId: 'p1', rating: 4, fit: 'true', author: 'Mara', body: 'Heavier than I expected.', ...more })
const shown = async () => (await request(app).get('/api/reviews/p1')).body.reviews

beforeEach(() => {
  orders.clear()
  admin = false
  caller++
})

describe('reviews', () => {
  it('shows one only after the owner approved it, without the order or the email', async () => {
    order('WITD-A')
    expect((await review('witd-a')).status).toBe(201)
    expect(await shown()).toEqual([])
    expect((await request(app).get('/api/admin/reviews')).status).toBe(401)

    admin = true
    const [waiting] = (await request(app).get('/api/admin/reviews')).body.reviews
    expect(waiting).toMatchObject({ status: 'pending', orderNumber: 'WITD-A' })
    await request(app).patch(`/api/admin/reviews/${waiting.id}`).send({ status: 'approved' })
    const [visible] = await shown()
    expect(visible).toMatchObject({ author: 'Mara', rating: 4, fit: 'true', size: 'M', color: 'Black' })
    expect(JSON.stringify(visible)).not.toMatch(/WITD-A|buyer@|orderId/i)
  })

  it('takes one review per piece and order', async () => {
    order('WITD-B')
    await review('WITD-B')
    expect((await review('WITD-B')).body.code).toBe('already')
    const { pieces } = (await request(app).post('/api/reviews/order').send({ orderNumber: 'WITD-B', email: 'buyer@example.com' })).body
    expect(pieces).toEqual([{ productId: 'p1', name: 'Tee', reviewed: true }])
  })

  it('answers a wrong number and a wrong email alike', async () => {
    order('WITD-C')
    const wrongEmail = await review('WITD-C', { email: 'else@example.com' })
    const wrongNumber = await review('WITD-NONE')
    expect([wrongEmail.status, wrongEmail.body]).toEqual([wrongNumber.status, wrongNumber.body])
    expect(wrongEmail.body.code).toBe('notFound')
  })

  it('refuses people who never got the piece', async () => {
    order('WITD-D', { paymentStatus: 'refunded' })
    order('WITD-E', { paymentStatus: 'pending' })
    order('WITD-F', { fulfillmentStatus: 'in_production' })
    order('WITD-G', { fulfillmentStatus: 'cancelled' })
    expect((await review('WITD-D')).body.code).toBe('notFound')
    expect((await review('WITD-E')).body.code).toBe('notFound')
    expect((await review('WITD-F')).body.code).toBe('tooEarly')
    expect((await review('WITD-G')).body.code).toBe('tooEarly')
  })

  it('refuses a piece that was not in the order, and nonsense', async () => {
    order('WITD-H')
    expect((await review('WITD-H', { productId: 'p2' })).status).toBe(404)
    for (const [bad, code] of [[{ rating: 6 }, 'rating'], [{ rating: '5' }, 'rating'], [{ author: ' ' }, 'author'], [{ body: 'ok' }, 'body'], [{ body: 'x'.repeat(2001) }, 'body']] as const) {
      expect((await review('WITD-H', bad)).body.code).toBe(code)
    }
  })
})
