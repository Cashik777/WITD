// These tests never touch the real Stripe API — stripe.webhooks.constructEvent
// is mocked to just parse whatever JSON body the test sends, and every data
// repository is an in-memory vi.fn() double. No live key, no real session,
// no real charge, ever (see CLAUDE.md note on the live STRIPE_SECRET_KEY).
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { Order } from '../models/Order.js'
import { sendOrderConfirmationEmail } from '../lib/email.js'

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
  discordAccountOnlyFrom: vi.fn(),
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

const removeMemberRole = vi.fn()
vi.mock('../lib/discord.js', () => ({ isDiscordConfigured: true, removeMemberRole }))
let endsWithRefund = false
vi.mock('./merchandising.js', () => ({ loadMerchandising: async () => ({ communityAccess: { days: 0, endsWithRefund } }) }))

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
    duplicatePaymentIntentIds: [],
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

  it('resumes fulfillment on retry for an order already marked paid by a prior attempt that crashed before ever calling createOrder — without re-marking payment or re-sending the confirmation email', async () => {
    const app = buildApp()
    // Simulates the state left behind by the bug: a first delivery already
    // got as far as marking the order paid, then died (e.g. productRepository
    // .findById threw) before ever reaching provider.createOrder — so
    // fulfillmentStatus is still its untouched initial 'pending'.
    const order = fakeOrder({
      id: 'order-stuck',
      stripeSessionId: 'cs_live_stuck',
      paymentStatus: 'paid',
      fulfillmentStatus: 'pending',
    })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)

    const event = completedSessionEvent('evt_resume_1', 'cs_live_stuck')
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(res.text).not.toBe('Order already marked paid — skipped.')
    expect(res.text).not.toBe('Already processed.')
    // Fulfillment actually ran this time.
    expect(fulfillmentProvider.createOrder).toHaveBeenCalledTimes(1)
    expect(orderRepository.update).toHaveBeenCalledWith(
      'order-stuck',
      expect.objectContaining({ fulfillmentStatus: 'submitted' }),
    )
    // But the payment-marking and confirmation email, which already
    // succeeded on the earlier attempt, must not happen a second time.
    expect(orderRepository.update).not.toHaveBeenCalledWith('order-stuck', expect.objectContaining({ paymentStatus: 'paid' }))
    expect(sendOrderConfirmationEmail).not.toHaveBeenCalled()
  })

  it('truly skips (no fulfillment re-attempt) once an order is both paid and fulfillment has already been attempted', async () => {
    const app = buildApp()
    const order = fakeOrder({
      id: 'order-done',
      stripeSessionId: 'cs_live_done',
      paymentStatus: 'paid',
      fulfillmentStatus: 'submitted',
    })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)

    const event = completedSessionEvent('evt_done_1', 'cs_live_done')
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(fulfillmentProvider.createOrder).not.toHaveBeenCalled()
  })

  it('flags a genuinely different payment_intent on an already-settled order as a duplicate payment, without auto-refunding or re-fulfilling', async () => {
    const app = buildApp()
    const order = fakeOrder({
      id: 'order-dup',
      stripeSessionId: 'cs_live_dup',
      paymentStatus: 'paid',
      fulfillmentStatus: 'submitted',
      stripePaymentIntentId: 'pi_original',
    })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)
    orderRepository.update.mockResolvedValue({ ...order, duplicatePaymentIntentIds: ['pi_second_charge'] })

    const event = {
      id: 'evt_dup_charge_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_live_dup',
          payment_status: 'paid',
          payment_intent: 'pi_second_charge',
          customer_details: { email: 'buyer@example.com' },
          shipping_details: null,
          metadata: {},
        },
      },
    }
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(fulfillmentProvider.createOrder).not.toHaveBeenCalled()
    expect(orderRepository.update).toHaveBeenCalledWith('order-dup', { duplicatePaymentIntentIds: ['pi_second_charge'] })
  })

  it('takes community access back after a full refund, only when the owner chose that', async () => {
    const app = buildApp()
    orderRepository.findByPaymentIntentId.mockResolvedValue(fakeOrder({ paymentStatus: 'paid' }))
    orderRepository.discordAccountOnlyFrom.mockResolvedValue('anna')
    const refund = (id: string, refunded: boolean) =>
      request(app)
        .post('/api/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ id, type: 'charge.refunded', data: { object: { payment_intent: 'pi_1', refunded } } }))

    endsWithRefund = false
    await refund('evt_access_1', true)
    endsWithRefund = true
    await refund('evt_access_2', false)
    expect(removeMemberRole).not.toHaveBeenCalled()

    // Discord being down must not make the refund look unhandled.
    removeMemberRole.mockRejectedValueOnce(new Error('down'))
    expect((await refund('evt_access_3', true)).status).toBe(200)
    expect(removeMemberRole).toHaveBeenCalledWith('anna')
  })

  it('never revives a refunded order when its original payment event is redelivered', async () => {
    const app = buildApp()
    const order = fakeOrder({ id: 'order-refunded', paymentStatus: 'refunded', stripePaymentIntentId: 'pi_1' })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)

    const event = completedSessionEvent('evt_refunded_1', 'cs_live_current')
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(orderRepository.update).not.toHaveBeenCalled()
    expect(fulfillmentProvider.createOrder).not.toHaveBeenCalled()
  })

  it('does not flag a redelivery of the same payment_intent as a duplicate payment', async () => {
    const app = buildApp()
    const order = fakeOrder({
      id: 'order-redelivered',
      stripeSessionId: 'cs_live_redelivered',
      paymentStatus: 'paid',
      fulfillmentStatus: 'submitted',
      stripePaymentIntentId: 'pi_1',
    })
    orderRepository.findByStripeSessionId.mockResolvedValue(order)

    const event = completedSessionEvent('evt_redelivery_1', 'cs_live_redelivered')
    const res = await request(app).post('/api/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(event))

    expect(res.status).toBe(200)
    expect(orderRepository.update).not.toHaveBeenCalled()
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
