// Never touches the real Stripe API — every stripe.* call used by these
// routes is a vi.fn() double, and STRIPE_SECRET_KEY/STRIPE_WEBHOOK_SECRET
// are never read for real Stripe network access here (see CLAUDE.md note on
// the live key this project actually runs on).
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import cookieParser from 'cookie-parser'
import request from 'supertest'
import type { Order } from '../models/Order.js'
import type { Product } from '../models/Product.js'
import type { Coupon } from '../models/Coupon.js'

const stripeSessionsCreate = vi.fn()
const stripeSessionsRetrieve = vi.fn()
const stripeSessionsExpire = vi.fn()
const stripeCouponsCreate = vi.fn().mockResolvedValue({ id: 'coupon_stripe_1' })

vi.mock('../lib/stripe.js', () => ({
  stripe: {
    checkout: { sessions: { create: stripeSessionsCreate, retrieve: stripeSessionsRetrieve, expire: stripeSessionsExpire } },
    coupons: { create: stripeCouponsCreate },
  },
  isStripeConfigured: true,
}))

const productRepository = { findById: vi.fn() }
vi.mock('../data/productsDb.js', () => ({ productRepository }))

const orderRepository = {
  findByOrderNumber: vi.fn(),
  findById: vi.fn(),
  findByEmail: vi.fn().mockResolvedValue([]),
  create: vi.fn(),
  update: vi.fn(),
}
vi.mock('../data/db.js', () => ({ orderRepository }))

const couponRepository = { findByCode: vi.fn(), markUsed: vi.fn(), release: vi.fn().mockResolvedValue(undefined) }
vi.mock('../data/couponsDb.js', () => ({ couponRepository }))

vi.mock('../lib/printfulStock.js', () => ({ getLiveAvailability: vi.fn().mockResolvedValue(null) }))

// Every request of this file comes from one address; the limit has its own test.
let visitor = 0
vi.mock('../lib/rateLimit.js', () => ({ rateLimitKey: () => `visitor-${visitor++}` }))
vi.mock('../lib/traffic.js', () => ({ resolveSource: vi.fn(() => 'direct'), resolveCampaign: vi.fn(() => ({ utm_campaign: 'dec' })) }))

const customerRepository = { findById: vi.fn() }
vi.mock('../data/customersDb.js', () => ({ customerRepository }))

vi.mock('../lib/auth.js', () => ({ verifySession: vi.fn(() => 'customer-1') }))

let checkoutRouter: express.Router

beforeAll(async () => {
  ;({ checkoutRouter } = await import('./checkout.js'))
})

function buildApp() {
  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api', checkoutRouter)
  return app
}

function fakeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    slug: 'tee',
    name: 'Tee',
    description: 'd',
    price: 50,
    priceUSD: null,
    priceEUR: null,
    currency: 'CAD',
    category: 'T-Shirts',
    collection: 'First Drop',
    images: ['/img.jpg'],
    imagesByColor: { Black: ['/img.jpg'] },
    colors: ['Black'],
    sizes: ['M'],
    availableSizes: ['M'],
    materials: 'cotton',
    fit: 'unisex',
    careInstructions: 'wash',
    sku: 'SKU1',
    tags: [],
    featured: false,
    new: false,
    bestseller: false,
    availability: 'in_stock',
    visibility: 'public',
    fulfillmentProvider: 'mock',
    providerProductId: null,
    providerVariantMappings: { 'Black-M': '123' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

function fakeCoupon(overrides: Partial<Coupon> = {}): Coupon {
  return {
    id: 'c1',
    code: 'CODE1',
    percentOff: 20,
    kind: 'game',
    used: false,
    usedByEmail: null,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    usedAt: null,
    ...overrides,
  }
}

function fakeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    orderNumber: 'WITD-TEST01',
    stripeSessionId: 'cs_live_old',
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

beforeEach(() => {
  vi.clearAllMocks()
  stripeCouponsCreate.mockResolvedValue({ id: 'coupon_stripe_1' })
  orderRepository.findByEmail.mockResolvedValue([])
  productRepository.findById.mockResolvedValue(fakeProduct())
  customerRepository.findById.mockResolvedValue({
    id: 'customer-1',
    email: 'buyer@example.com',
    firstName: null,
    lastName: null,
    age: null,
  })
})

describe('POST /api/create-checkout-session — language', () => {
  const pay = async (body: object) => {
    stripeSessionsCreate.mockReset()
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_lang', url: 'https://checkout.stripe.test/cs_lang' })
    orderRepository.create.mockImplementation(async (order: Order) => order)
    const res = await request(buildApp())
      .post('/api/create-checkout-session')
      .send({ items: [{ productId: 'p1', size: 'M', color: 'Black', quantity: 1 }], email: 'buyer@example.com', ...body })
    expect(res.status).toBe(200)
    return stripeSessionsCreate.mock.calls[0][0]
  }

  it('brings a French shopper back to the French pages, and still charges in CAD', async () => {
    const session = await pay({ locale: 'fr' })
    expect(session.locale).toBe('fr')
    expect(session.success_url).toContain('/fr/order-confirmation')
    expect(session.cancel_url).toMatch(/\/fr\/cart/)
    expect(session.line_items[0].price_data.currency).toBe('cad')
  })

  it('leaves English addresses without a prefix, and never trusts an unknown language', async () => {
    for (const locale of ['en', '//evil.example']) {
      const session = await pay({ locale })
      expect(session.success_url).toMatch(/^https?:\/\/[^/]+\/order-confirmation/)
    }
  })
})

describe('POST /api/create-checkout-session — what is stored and what is refused', () => {
  const order = (items: object[]) => request(buildApp()).post('/api/create-checkout-session').send({ items, email: 'buyer@example.com' })
  const one = { productId: 'p1', size: 'M', color: 'Black', quantity: 1 }

  it('keeps the campaign the visit came from with the order', async () => {
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_c', url: 'https://checkout.stripe.test/cs_c' })
    orderRepository.create.mockImplementation(async (o: Order) => o)
    await order([one])
    expect(orderRepository.create.mock.calls[0][0].campaign).toEqual({ utm_campaign: 'dec' })
  })

  it('says why in a word the page can translate', async () => {
    stripeSessionsCreate.mockReset()
    expect((await order([])).body.code).toBe('emptyCart')
    const variant = await order([{ ...one, size: 'XXL' }])
    expect(variant.status).toBeGreaterThanOrEqual(400)
    expect(variant.body).toMatchObject({ code: 'variant', product: 'p1' })
    productRepository.findById.mockResolvedValue(null)
    expect((await order([one])).body.code).toBe('gone')
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
  })
})

describe('POST /api/create-checkout-session — coupon is never burned for nothing', () => {
  it('releases the coupon if creating the Stripe session itself fails', async () => {
    const app = buildApp()
    couponRepository.findByCode.mockResolvedValue(fakeCoupon({ code: 'GAME1' }))
    couponRepository.markUsed.mockResolvedValue(fakeCoupon({ code: 'GAME1', used: true }))
    stripeSessionsCreate.mockRejectedValue(new Error('Stripe is down'))

    const res = await request(app)
      .post('/api/create-checkout-session')
      .send({ items: [{ productId: 'p1', size: 'M', color: 'Black', quantity: 1 }], email: 'buyer@example.com', couponCode: 'GAME1' })

    expect(res.status).toBe(500)
    expect(couponRepository.release).toHaveBeenCalledWith('GAME1')
    expect(orderRepository.create).not.toHaveBeenCalled()
  })

  it('releases an already-claimed game coupon if the welcome coupon slot fails to claim', async () => {
    const app = buildApp()
    couponRepository.findByCode.mockImplementation(async (code: string) => {
      if (code === 'GAME2') return fakeCoupon({ code: 'GAME2', kind: 'game' })
      if (code === 'WELC2') return fakeCoupon({ code: 'WELC2', kind: 'newsletter_welcome', percentOff: 10 })
      return null
    })
    couponRepository.markUsed.mockImplementation(async (code: string) => {
      if (code === 'GAME2') return fakeCoupon({ code: 'GAME2', used: true })
      return null // welcome code lost the race — someone else just used it
    })

    const res = await request(app).post('/api/create-checkout-session').send({
      items: [{ productId: 'p1', size: 'M', color: 'Black', quantity: 1 }],
      email: 'buyer@example.com',
      couponCode: 'GAME2',
      welcomeCouponCode: 'WELC2',
    })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/already been used/)
    expect(couponRepository.release).toHaveBeenCalledWith('GAME2')
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
  })
})

describe('POST /api/checkout/resume/:orderNumber — never double-charges', () => {
  it('expires the old open session and opens a fresh one for a genuinely abandoned order', async () => {
    const app = buildApp()
    const order = fakeOrder()
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    orderRepository.findById.mockResolvedValue(order) // the post-expire re-read
    stripeSessionsRetrieve.mockResolvedValue({ payment_status: 'unpaid', status: 'open' })
    stripeSessionsExpire.mockResolvedValue({ status: 'expired' })
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(200)
    expect(res.body.url).toBe('https://checkout.stripe.com/new')
    expect(stripeSessionsExpire).toHaveBeenCalledWith('cs_live_old')
    expect(orderRepository.update).toHaveBeenCalledWith('order-1', { stripeSessionId: 'cs_live_new' })
  })

  it('refuses to open a second session when the old one was already paid', async () => {
    const app = buildApp()
    const order = fakeOrder()
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    stripeSessionsRetrieve.mockResolvedValue({ payment_status: 'paid', status: 'complete' })

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(409)
    expect(stripeSessionsExpire).not.toHaveBeenCalled()
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
  })

  it('refuses a second session if a webhook paid the order in the gap right after the expire attempt', async () => {
    const app = buildApp()
    const order = fakeOrder()
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    stripeSessionsRetrieve.mockResolvedValue({ payment_status: 'unpaid', status: 'open' })
    stripeSessionsExpire.mockResolvedValue({ status: 'expired' })
    // The webhook landed between the expire call and our re-read.
    orderRepository.findById.mockResolvedValue({ ...order, paymentStatus: 'paid' })

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(400)
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
  })

  it('refuses a second session when expire() itself fails because the customer paid in that exact instant', async () => {
    const app = buildApp()
    const order = fakeOrder()
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    // First retrieve (before expire): still looks open/unpaid.
    stripeSessionsRetrieve
      .mockResolvedValueOnce({ payment_status: 'unpaid', status: 'open' })
      // Re-check retrieve after expire() rejects: now shows paid.
      .mockResolvedValueOnce({ payment_status: 'paid', status: 'complete' })
    stripeSessionsExpire.mockRejectedValue(new Error('Cannot expire a session that already completed'))
    // Our own DB hasn't processed that webhook yet — paymentStatus would
    // still read 'pending' here if this check trusted it instead of
    // re-asking Stripe directly, which is exactly the bug this covers.
    orderRepository.findById.mockResolvedValue(order)

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(409)
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
    expect(orderRepository.update).not.toHaveBeenCalled()
  })

  it('refuses a second session when expire() fails and the follow-up status re-check also fails (status genuinely unknown)', async () => {
    const app = buildApp()
    const order = fakeOrder()
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    stripeSessionsRetrieve
      .mockResolvedValueOnce({ payment_status: 'unpaid', status: 'open' })
      .mockRejectedValueOnce(new Error('Stripe API temporarily unavailable'))
    stripeSessionsExpire.mockRejectedValue(new Error('Cannot expire a session that already completed'))

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(503)
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
  })

  it('refuses a second session when the very first status check fails', async () => {
    const app = buildApp()
    orderRepository.findByOrderNumber.mockResolvedValue(fakeOrder())
    orderRepository.findById.mockResolvedValue(fakeOrder())
    stripeSessionsRetrieve.mockReset().mockRejectedValue(new Error('Stripe API unavailable'))
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })

    const res = await request(app).post('/api/checkout/resume/WITD-TEST01').set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(503)
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
  })

  it('refuses a second session while the old one is still open because expire() failed', async () => {
    const app = buildApp()
    orderRepository.findByOrderNumber.mockResolvedValue(fakeOrder())
    orderRepository.findById.mockResolvedValue(fakeOrder())
    stripeSessionsRetrieve.mockReset().mockResolvedValue({ payment_status: 'unpaid', status: 'open' })
    stripeSessionsExpire.mockReset().mockRejectedValue(new Error('network'))
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })

    const res = await request(app).post('/api/checkout/resume/WITD-TEST01').set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(503)
    expect(stripeSessionsCreate).not.toHaveBeenCalled()
  })

  it('coalesces two concurrent resume requests for the same order into a single Stripe session', async () => {
    const app = buildApp()
    const order = fakeOrder()
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    orderRepository.findById.mockResolvedValue(order)
    // A small artificial delay on the first Stripe call so the two
    // concurrent requests below genuinely overlap in time — with
    // instantly-resolving mocks, Node's event loop would otherwise just
    // process them one after the other with no real chance to race.
    stripeSessionsRetrieve.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve({ payment_status: 'unpaid', status: 'open' }), 20)),
    )
    stripeSessionsExpire.mockResolvedValue({ status: 'expired' })
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })

    const [first, second] = await Promise.all([
      request(app).post('/api/checkout/resume/WITD-TEST01').set('Cookie', 'witd_customer_session=token'),
      request(app).post('/api/checkout/resume/WITD-TEST01').set('Cookie', 'witd_customer_session=token'),
    ])

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(second.body.url).toBe(first.body.url)
    expect(stripeSessionsCreate).toHaveBeenCalledTimes(1)
  })
})

describe('POST /api/checkout/resume/:orderNumber — coupon re-claim', () => {
  it('re-claims a coupon that was released (e.g. by the checkout.session.expired webhook) instead of reusing it unvalidated', async () => {
    const app = buildApp()
    const order = fakeOrder({ couponCode: 'GAME1', discount: 10, total: 70 })
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    orderRepository.findById.mockResolvedValue(order)
    stripeSessionsRetrieve.mockResolvedValue({ payment_status: 'unpaid', status: 'open' })
    stripeSessionsExpire.mockResolvedValue({ status: 'expired' })
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })
    // Released: shows unused now, same as right after an expired-webhook
    // release — but still genuinely available (nobody else grabbed it).
    couponRepository.findByCode.mockResolvedValue(fakeCoupon({ code: 'GAME1', percentOff: 20, used: false }))
    couponRepository.markUsed.mockResolvedValue(fakeCoupon({ code: 'GAME1', percentOff: 20, used: true, usedByEmail: 'buyer@example.com' }))

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(200)
    expect(couponRepository.markUsed).toHaveBeenCalledWith('GAME1', 'buyer@example.com')
    expect(stripeSessionsCreate).toHaveBeenCalledTimes(1)
    // The order's own recorded discount/couponCode didn't need to change —
    // the same coupon is honored, just properly re-claimed first.
    expect(orderRepository.update).not.toHaveBeenCalledWith(
      'order-1',
      expect.objectContaining({ couponCode: null }),
    )
  })

  it('withdraws the new session if the coupon was released and taken by someone else before the session id was stored', async () => {
    const app = buildApp()
    const order = fakeOrder({ couponCode: 'GAME9', discount: 10, total: 70 })
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    orderRepository.findById.mockResolvedValue(order)
    stripeSessionsRetrieve.mockReset().mockResolvedValue({ payment_status: 'unpaid', status: 'open' })
    stripeSessionsExpire.mockReset().mockResolvedValue({ status: 'expired' })
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })
    couponRepository.findByCode
      .mockReset()
      .mockResolvedValueOnce(fakeCoupon({ code: 'GAME9', used: true, usedByEmail: 'buyer@example.com' }))
      .mockResolvedValueOnce(fakeCoupon({ code: 'GAME9', used: true, usedByEmail: 'someone-else@example.com' }))
    couponRepository.markUsed.mockReset().mockResolvedValue(null)

    const res = await request(app).post('/api/checkout/resume/WITD-TEST01').set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(409)
    expect(stripeSessionsExpire).toHaveBeenLastCalledWith('cs_live_new')
  })

  it('does not re-call markUsed for a coupon still correctly marked used by this same customer', async () => {
    const app = buildApp()
    const order = fakeOrder({ couponCode: 'GAME2', discount: 10, total: 70 })
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    orderRepository.findById.mockResolvedValue(order)
    stripeSessionsRetrieve.mockResolvedValue({ payment_status: 'unpaid', status: 'open' })
    stripeSessionsExpire.mockResolvedValue({ status: 'expired' })
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })
    couponRepository.findByCode.mockResolvedValue(
      fakeCoupon({ code: 'GAME2', percentOff: 20, used: true, usedByEmail: 'buyer@example.com' }),
    )

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(200)
    expect(couponRepository.markUsed).not.toHaveBeenCalled()
  })

  it('drops a coupon that someone else has genuinely claimed in the meantime, and corrects the order\'s own discount/total to match', async () => {
    const app = buildApp()
    const order = fakeOrder({ couponCode: 'GAME3', discount: 10, total: 70, subtotal: 50, shipping: 30 })
    orderRepository.findByOrderNumber.mockResolvedValue(order)
    orderRepository.findById.mockResolvedValue(order)
    stripeSessionsRetrieve.mockResolvedValue({ payment_status: 'unpaid', status: 'open' })
    stripeSessionsExpire.mockResolvedValue({ status: 'expired' })
    stripeSessionsCreate.mockResolvedValue({ id: 'cs_live_new', url: 'https://checkout.stripe.com/new' })
    // Released, and someone else already holds it now.
    couponRepository.findByCode.mockResolvedValue(fakeCoupon({ code: 'GAME3', percentOff: 20, used: false }))
    couponRepository.markUsed.mockResolvedValue(null)

    const res = await request(app)
      .post('/api/checkout/resume/WITD-TEST01')
      .set('Cookie', 'witd_customer_session=token')

    expect(res.status).toBe(200)
    expect(orderRepository.update).toHaveBeenCalledWith(
      'order-1',
      expect.objectContaining({ couponCode: null, discount: 0, total: 80 }),
    )
  })
})
