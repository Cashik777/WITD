// These tests never touch the real Stripe API — stripe.webhooks.constructEvent
// is mocked to just parse whatever JSON body the test sends, and every data
// repository is an in-memory vi.fn() double. No live key, no real session,
// no real charge, ever (see CLAUDE.md note on the live STRIPE_SECRET_KEY).
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { Order } from '../models/Order.js'

const constructEvent = vi.fn((body: Buffer) => JSON.parse(body.toString('utf8')))

vi.mock('../lib/stripe.js', () => ({
  stripe: { webhooks: { constructEvent } },
  isStripeConfigured: true,
}))

const orderRepository = {
  findByStripeSessionId: vi.fn(),
  findByPaymentIntentId: vi.fn(),
  findById: vi.fn(),
  findByTrackingNumber: vi.fn(),
  update: vi.fn(),
}
vi.mock('../data/db.js', () => ({ orderRepository }))

const couponRepository = { release: vi.fn() }
vi.mock('../data/couponsDb.js', () => ({ couponRepository }))

const productRepository = { findById: vi.fn() }
vi.mock('../data/productsDb.js', () => ({ productRepository }))

const fulfillmentProvider = {
  name: 'mock' as const,
  createOrder: vi.fn().mockResolvedValue({ fulfillmentOrderId: 'pf-1', status: 'submitted' }),
}
vi.mock('../lib/fulfillment/index.js', () => ({ getFulfillmentProvider: vi.fn(() => fulfillmentProvider) }))

vi.mock('../lib/email.js', () => ({
  sendOrderConfirmationEmail: vi.fn(),
  sendInProductionEmail: vi.fn(),
  sendShippingNotificationEmail: vi.fn(),
  sendDeliveredEmail: vi.fn(),
}))

vi.mock('../lib/aftership.js', () => ({ registerTracking: vi.fn() }))

const trafficRepository = { recordOrder: vi.fn() }
vi.mock('../data/trafficDb.js', () => ({ trafficRepository }))

vi.mock('../data/customersDb.js', () => ({
  customerRepository: { setVerificationEmailStatusByEmailId: vi.fn() },
}))

let webhookRouter: express.Router

beforeAll(async () => {
  // webhooks.ts reads STRIPE_WEBHOOK_SECRET at module-load time — must be
  // set before the (dynamic, post-mock) import below, not before the
  // hoisted static imports above.
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test'
  ;({ webhookRouter } = await import('./webhooks.js'))
})

function buildApp() {
  const app = express()
  app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRouter)
  return app
}

function fakeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    orderNumber: 'WITD-TEST01',
    stripeSessionId: 'cs_live_current',
    stripePaymentIntentId: null,
    paymentStatus: 'pending',
    fulfillmentStatus: 'pending',
    locale: 'en',
    customer: { email: 'buyer@example.com' },
    items: [{ productId: 'p1', name: 'Tee', size: 'M', color: 'Black', quantity: 1, unitPrice: 50 }],
    subtotal: 50,
    discount: 0,
    couponCode: null,
    secondaryCouponCode: null,
    shipping: 30,
    tax: 0,
    total: 80,
    currency: 'CAD',
    shippingAddress: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    fulfillmentProvider: null,
    fulfillmentOrderId: null,
    trackingNumber: null,
    trackingUrl: null,
    discordVerifiedAt: null,
    source: 'direct',
    ...overrides,
  }
}

function completedSessionEvent(id: string, sessionId: string, metadata: Record<string, string> = {}) {
  return {
    id,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: sessionId,
        payment_status: 'paid',
        payment_intent: 'pi_1',
        customer_details: { email: 'buyer@example.com' },
        shipping_details: null,
        metadata,
      },
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  productRepository.findById.mockResolvedValue({ id: 'p1', fulfillmentProvider: 'mock' })
})

describe('POST /api/webhooks/stripe — checkout.session.completed idempotency', () => {
  it('lets a genuine Stripe retry reprocess an event whose first attempt failed, instead of wedging the order at pending forever', async () => {
    const app = buildApp()
    const order = fakeOrder({ id: 'order-fail', stripeSessionId: 'cs_live_fail' })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)

    // First attempt: the "mark paid" write fails (e.g. a transient DB error).
    orderRepository.update.mockRejectedValueOnce(new Error('transient db error'))

    const event = completedSessionEvent('evt_retry_1', 'cs_live_fail')
    const first = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))
    expect(first.status).toBe(500)

    // Second delivery of the *same* event id (what Stripe actually does on
    // a 500) must not be short-circuited to "Already processed" — it must
    // really retry the update.
    orderRepository.update.mockResolvedValueOnce({ ...order, paymentStatus: 'paid' })
    const second = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(second.status).toBe(200)
    expect(second.text).not.toBe('Already processed.')
    // More than just the one failed attempt happened — the retry actually
    // re-ran the handler instead of being short-circuited by guard #1.
    expect(orderRepository.update.mock.calls.length).toBeGreaterThan(1)
    expect(orderRepository.update).toHaveBeenCalledWith('order-fail', expect.objectContaining({ paymentStatus: 'paid' }))
  })

  it('still collapses two near-simultaneous deliveries of the same successful event into a single fulfillment', async () => {
    const app = buildApp()
    const order = fakeOrder({ id: 'order-ok', stripeSessionId: 'cs_live_ok' })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)
    orderRepository.update.mockResolvedValue({ ...order, paymentStatus: 'paid' })

    const event = completedSessionEvent('evt_dup_1', 'cs_live_ok')
    const first = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))
    const second = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(second.text).toBe('Already processed.')
    expect(fulfillmentProvider.createOrder).toHaveBeenCalledTimes(1)
  })

  it('finds the order by metadata.orderId when the session id no longer matches (e.g. after /checkout/resume replaced it)', async () => {
    const app = buildApp()
    const order = fakeOrder({ id: 'order-resumed', stripeSessionId: 'cs_live_new' })
    orderRepository.findByStripeSessionId.mockResolvedValue(null) // old session id, no longer on the order
    orderRepository.findById.mockResolvedValue(order)
    orderRepository.update.mockResolvedValue({ ...order, paymentStatus: 'paid' })

    const event = completedSessionEvent('evt_meta_1', 'cs_live_old', { orderId: 'order-resumed' })
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(orderRepository.findById).toHaveBeenCalledWith('order-resumed')
    expect(orderRepository.update).toHaveBeenCalledWith('order-resumed', expect.objectContaining({ paymentStatus: 'paid' }))
  })
})

describe('POST /api/webhooks/stripe — checkout.session.expired coupon release', () => {
  it('releases both coupon slots when the expiring session is still the order\'s current, unpaid one', async () => {
    const app = buildApp()
    const order = fakeOrder({
      id: 'order-expired',
      stripeSessionId: 'cs_live_expiring',
      couponCode: 'GAME1',
      secondaryCouponCode: 'WELCOME1',
    })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)

    const event = { id: 'evt_exp_1', type: 'checkout.session.expired', data: { object: { id: 'cs_live_expiring', metadata: {} } } }
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(couponRepository.release).toHaveBeenCalledWith('GAME1')
    expect(couponRepository.release).toHaveBeenCalledWith('WELCOME1')
  })

  it('does not release a coupon for a session that /checkout/resume already superseded', async () => {
    const app = buildApp()
    // Order now points at a *different*, newer session — found only via the
    // metadata fallback, exactly like a resumed order's stale session would be.
    const order = fakeOrder({ id: 'order-superseded', stripeSessionId: 'cs_live_new', couponCode: 'GAME2' })
    orderRepository.findByStripeSessionId.mockResolvedValue(null)
    orderRepository.findById.mockResolvedValue(order)

    const event = {
      id: 'evt_exp_2',
      type: 'checkout.session.expired',
      data: { object: { id: 'cs_live_old_superseded', metadata: { orderId: 'order-superseded' } } },
    }
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(couponRepository.release).not.toHaveBeenCalled()
  })

  it('does not release a coupon once the order is already paid', async () => {
    const app = buildApp()
    const order = fakeOrder({ id: 'order-paid', stripeSessionId: 'cs_live_paid', paymentStatus: 'paid', couponCode: 'GAME3' })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)

    const event = { id: 'evt_exp_3', type: 'checkout.session.expired', data: { object: { id: 'cs_live_paid', metadata: {} } } }
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(couponRepository.release).not.toHaveBeenCalled()
  })
})
