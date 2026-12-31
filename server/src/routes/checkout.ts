import { asyncRouter } from '../lib/asyncRouter.js'
import rateLimit from 'express-rate-limit'
import { stripe, isStripeConfigured } from '../lib/stripe.js'
import { productRepository } from '../data/productsDb.js'
import { orderRepository } from '../data/db.js'
import { couponRepository } from '../data/couponsDb.js'
import { couponErrorCode, validateCoupon } from '../lib/couponValidation.js'
import { generateOrderNumber } from '../lib/orderNumber.js'
import { generateOrderId } from '../lib/orderId.js'
import { requireCustomer, type CustomerRequest } from '../lib/requireCustomer.js'
import type { Order, OrderItem, OrderLocale } from '../models/Order.js'
import { variantKey } from '../models/Product.js'
import { getLiveAvailability } from '../lib/printfulStock.js'
import { rateLimitKey } from '../lib/rateLimit.js'
import { resolveCampaign, resolveSource } from '../lib/traffic.js'
import { shippingFor, storefrontPath } from '../lib/shipping.js'

export const checkoutRouter = asyncRouter()

// Belt-and-suspenders: today the only two coupon-creation paths hardcode
// 20% ('game') and 10% ('newsletter_welcome'), so 35% ('game' + a future
// 15% 'drop') is already the structural maximum — nothing lets a customer
// set percentOff themselves. This cap just means a future typo'd coupon
// (e.g. a manually-issued 'drop' accidentally created at 95%) can never
// combine into a runaway discount; it never changes the normal 20/30/35%
// outcomes.
const MAX_COMBINED_PERCENT_OFF = 35

// Each call here creates a real Stripe Checkout Session and a `pending`
// order row, and (per item) calls Printful's live-stock API — unlimited,
// that's a free way to spam our own DB, burn Stripe/Printful API quota, and
// (since the coupon code is checked in this same handler) brute-force
// coupon codes. 20 per 5 minutes is well above anything a real shopper
// hits retrying a card or tweaking their cart, but stops a script cold.
const checkoutLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { error: 'Too many checkout attempts. Please wait a few minutes and try again.', code: 'tooMany' },
})

// Read-only (never calls markUsed), so it's safe to fire on every edit to
// either coupon field — but still rate-limited since it's still a coupon
// lookup an attacker could otherwise hammer. Generous because a customer
// typing two codes plus an email can easily trigger several debounced
// calls in a normal checkout.
const previewLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
})

interface CheckoutRequestItem {
  productId: string
  size: string
  color: string
  quantity: number
}

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173'

// Flat shipping is deliberately well above what Printful actually charges us
// per order (see the real per-destination rates checked against the live
// API — mostly $7-16 CAD) — the gap is intentional, to make "just add a
// little more for free shipping" a real nudge toward the threshold instead
// of a rounding error.
//
// Everything that actually moves money (this, and unitPrice below) is CAD
// only — our Stripe account's settlement currency (verified via GET
// /v1/account: default_currency "cad"). Charging in CAD regardless of where
// the customer's card is from means a customer with a EUR card shipping to
// Canada is charged exactly what a CAD customer would be, never more —
// their own card network converts CAD to their card's currency at its own
// real rate, not at a markup we set. (The site used to also show a CAD/
// USD/EUR browsing-estimate toggle; it was removed entirely rather than
// kept as a second, inevitably-drifting number — see git history for
// CurrencyContext.tsx/lib/price.ts if you need the old approach.)
// The numbers themselves live in lib/shipping.ts.

// Which language every order-lifecycle email goes out in (see
// server/src/lib/email.ts) — the site's locale at checkout time, same
// client-selected/not-security-sensitive treatment as currency above.
function resolveLocale(raw: unknown): OrderLocale {
  if (raw === 'fr' || raw === 'de' || raw === 'es') return raw
  return 'en'
}

// Lets the checkout page show the real combined discount (and, per field,
// why a code isn't being applied) *before* the customer commits to
// checking out — same validateCoupon() the real route uses, just never
// calling markUsed, so running this never burns a code or creates
// anything. Called by Checkout.tsx on every edit to either coupon field.
checkoutRouter.post('/checkout/preview-discount', previewLimiter, async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()

  let gamePercentOff = 0
  let welcomePercentOff = 0
  let gameError: string | null = null
  let welcomeError: string | null = null
  let gameErrorCode: string | null = null
  let welcomeErrorCode: string | null = null

  try {
    const result = await validateCoupon(
      req.body?.couponCode,
      'game',
      { notFound: 'That code is not valid.', expired: 'This code has expired — trace the shape again for a new one.' },
      email
    )
    gamePercentOff = result.percentOff
  } catch (err) {
    gameErrorCode = couponErrorCode(err)
    gameError = err instanceof Error ? err.message : 'That code is not valid.'
  }

  try {
    const result = await validateCoupon(
      req.body?.welcomeCouponCode,
      ['newsletter_welcome', 'drop'],
      { notFound: 'That welcome code is not valid.', expired: 'This welcome code has expired.' },
      email
    )
    welcomePercentOff = result.percentOff
  } catch (err) {
    welcomeErrorCode = couponErrorCode(err)
    welcomeError = err instanceof Error ? err.message : 'That welcome code is not valid.'
  }

  const percentOff = Math.min(gamePercentOff + welcomePercentOff, MAX_COMBINED_PERCENT_OFF)
  res.json({ percentOff, gameError, welcomeError, gameErrorCode, welcomeErrorCode })
})

checkoutRouter.post('/create-checkout-session', checkoutLimiter, async (req, res) => {
  try {
    if (!isStripeConfigured || !stripe) {
      return res.status(503).json({
        error:
          'Stripe is not connected yet. Add STRIPE_SECRET_KEY to server/.env (test-mode key) to enable checkout.',
      })
    }

    const rawItems = req.body?.items as CheckoutRequestItem[] | undefined
    const email = String(req.body?.email ?? '').trim()

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ error: 'Cart is empty.', code: 'emptyCart' })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid email is required to check out.', code: 'email' })
    }

    const locale = resolveLocale(req.body?.locale)

    // --- Server-side validation. Nothing about price, product identity, or
    // stock comes from the browser past this point. ---
    const items: OrderItem[] = []
    for (const raw of rawItems) {
      const product = await productRepository.findById(raw.productId)
      if (!product) {
        return res.status(400).json({ error: `Unknown product: ${raw.productId}`, code: 'gone' })
      }
      const quantity = Number(raw.quantity)
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        return res.status(400).json({ error: `Invalid quantity for ${product.name}.`, code: 'quantity', product: product.id })
      }
      if (!product.colors.includes(raw.color)) {
        return res.status(400).json({ error: `Invalid color "${raw.color}" for ${product.name}.`, code: 'variant', product: product.id })
      }
      if (!product.availableSizes.includes(raw.size)) {
        return res.status(400).json({ error: `${product.name} is not available in size ${raw.size}.`, code: 'variant', product: product.id })
      }
      // Not every color carries every size `availableSizes` lists (Printful
      // often only stocks a garment's largest/smallest sizes in a subset of
      // colorways) — providerVariantMappings is the real source of truth for
      // a given color+size combo. Reject here rather than letting a customer
      // pay for something PrintfulProvider.createOrder can't actually submit
      // (see its own comment on why a missing mapping throws there too).
      if (
        Object.keys(product.providerVariantMappings).length > 0 &&
        !product.providerVariantMappings[variantKey(raw.color, raw.size)]
      ) {
        return res.status(400).json({ error: `${product.name} is not available in ${raw.color} / ${raw.size}.`, code: 'variant', product: product.id })
      }
      // Beyond "does this variant exist" — is it in stock at the supplier
      // *right now*. The product page already shows this live (see
      // printfulStock.ts), but minutes can pass between loading it and
      // checking out, so it's re-checked here too, right before payment.
      // A failed/slow live check (liveAvailability === null) must never
      // block checkout on its own — only an explicit "false" does.
      const liveAvailability = await getLiveAvailability(product).catch(() => null)
      if (liveAvailability?.[variantKey(raw.color, raw.size)] === false) {
        return res.status(400).json({
          error: `${product.name} just went out of stock in ${raw.color} / ${raw.size}.`,
          code: 'soldOut',
          product: product.id,
        })
      }
      items.push({
        productId: product.id,
        name: product.name,
        size: raw.size,
        color: raw.color,
        quantity,
        unitPrice: product.price, // CAD, server-side — the only price Stripe ever sees (see the CAD note above)
        image: product.imagesByColor[raw.color]?.[0] ?? product.images[0],
      })
    }

    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)

    // Both slots are optional and independent, and — deliberately — the only
    // two that can ever combine on one order: the homepage trace-the-shape
    // reward (kind 'game', 20%) and whichever marketing coupon the customer
    // holds — an automatic 'newsletter_welcome' (10%) or a manually-issued
    // 'drop' code (15%, sent out for an actual new-collection announcement).
    // A customer only ever holds one of those two at a time in practice, so
    // they share one slot. Each slot is checked against its allowed kind(s)
    // so a marketing code can't be typed into the game slot to make two
    // marketing codes stack, or vice versa — "exactly one of each kind", not
    // "any two codes". Both are single-use and first-paid-order-only.
    let gameCoupon: { code: string | null; percentOff: number }
    let welcomeCoupon: { code: string | null; percentOff: number }
    try {
      gameCoupon = await validateCoupon(
        req.body?.couponCode,
        'game',
        { notFound: 'That code is not valid.', expired: 'This code has expired — trace the shape again for a new one.' },
        email
      )
      welcomeCoupon = await validateCoupon(
        req.body?.welcomeCouponCode,
        ['newsletter_welcome', 'drop'],
        { notFound: 'That welcome code is not valid.', expired: 'This welcome code has expired.' },
        email
      )
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'That code is not valid.', code: couponErrorCode(err) })
    }

    const appliedCouponCode = gameCoupon.code
    const appliedWelcomeCouponCode = welcomeCoupon.code
    const combinedPercentOff = Math.min(gameCoupon.percentOff + welcomeCoupon.percentOff, MAX_COMBINED_PERCENT_OFF)
    const discount = combinedPercentOff > 0 ? Math.round(subtotal * (combinedPercentOff / 100) * 100) / 100 : 0

    const shipping = shippingFor(subtotal)
    const total = subtotal - discount + shipping
    const percentOff = discount > 0 ? (discount / subtotal) * 100 : 0

    // Claim both coupons atomically *now*, before anything else is created.
    // markUsed is an UPDATE ... WHERE used = false — only one of two racing
    // requests for the same code can ever win it. The validation above only
    // read a snapshot a moment earlier and can't be trusted as the real
    // single-use guarantee; this is the actual gate. Claiming before the
    // Stripe session exists means a losing request is rejected outright
    // instead of walking away with a second, equally valid, discounted
    // session for a code that's already spoken for.
    if (gameCoupon.code && !(await couponRepository.markUsed(gameCoupon.code, email))) {
      return res.status(400).json({ error: 'That code has already been used.', code: 'couponUsed' })
    }
    if (welcomeCoupon.code && !(await couponRepository.markUsed(welcomeCoupon.code, email))) {
      // The game coupon (if any) was just claimed above, but this request is
      // about to fail and no order/session will exist to redeem it against —
      // give it back rather than burning it for nothing.
      if (gameCoupon.code) await couponRepository.release(gameCoupon.code).catch(() => {})
      return res.status(400).json({ error: 'That welcome code has already been used.', code: 'couponUsed' })
    }

    // Create our own order record *before* redirecting to Stripe, in
    // `pending` state. The webhook flips it to `paid` — fulfillment is only
    // ever triggered from there, never from this route.
    const orderId = generateOrderId()
    const now = new Date().toISOString()
    const order: Order = {
      id: orderId,
      orderNumber: generateOrderNumber(),
      stripeSessionId: '', // filled in right after the Stripe session is created
      stripePaymentIntentId: null, // filled in from the webhook once payment completes
      paymentStatus: 'pending',
      fulfillmentStatus: 'pending',
      locale,
      customer: { email },
      items,
      subtotal,
      discount,
      couponCode: appliedCouponCode,
      secondaryCouponCode: appliedWelcomeCouponCode,
      shipping,
      tax: 0,
      total,
      currency: 'CAD', // what's actually charged — see the CAD note above
      shippingAddress: null,
      createdAt: now,
      updatedAt: now,
      fulfillmentProvider: null,
      fulfillmentOrderId: null,
      trackingNumber: null,
      trackingUrl: null,
      discordVerifiedAt: null,
      // Resolved from the session's witd_src cookie (set by /api/track on
      // an earlier page view) — never trusted from the request body, since
      // this is the figure that ends up in sales-attribution reporting.
      source: resolveSource(req, res, {}),
      campaign: resolveCampaign(req, res),
      duplicatePaymentIntentIds: [],
    }

    const combinedCouponLabel = [appliedCouponCode, appliedWelcomeCouponCode].filter(Boolean).join('+') || null

    let session: Awaited<ReturnType<typeof stripe.checkout.sessions.create>>
    try {
      session = await stripe.checkout.sessions.create(
        await buildSessionParams({ items, shipping, email, orderId, percentOff, couponCode: combinedCouponLabel, locale }),
      )
      order.stripeSessionId = session.id
      await orderRepository.create(order)
    } catch (err) {
      // Neither a Stripe session nor an order row exists for these claims —
      // give any claimed coupon(s) back rather than silently burning them on
      // a request that never produced anything to redeem them against.
      if (appliedCouponCode) await couponRepository.release(appliedCouponCode).catch(() => {})
      if (appliedWelcomeCouponCode) await couponRepository.release(appliedWelcomeCouponCode).catch(() => {})
      throw err
    }

    res.json({ url: session.url })
  } catch (err) {
    console.error('create-checkout-session failed', err)
    res.status(500).json({ error: 'Could not start checkout. Please try again.', code: 'failed' })
  }
})

// A coupon is applied as a real Stripe Coupon/discount rather than by just
// shaving the line item prices down — that way Stripe's own hosted page
// renders a distinct "Discount" row in the order summary (coupon name and
// the amount it took off), so the customer sees plainly that a discount was
// applied instead of just noticing smaller prices and maybe not connecting
// the dots. A fresh one-off Coupon object is created per checkout; it isn't
// reused, so there's nothing to clean up afterward.
async function buildSessionParams(args: {
  items: OrderItem[]
  shipping: number
  email: string | undefined
  orderId: string
  percentOff?: number
  couponCode?: string | null
  locale: OrderLocale | undefined
}): Promise<import('stripe').default.Checkout.SessionCreateParams> {
  const { items, shipping, email, orderId, percentOff = 0, couponCode, locale } = args
  // Always CAD — see the note up top for why.
  const currency = 'cad'

  let discounts: import('stripe').default.Checkout.SessionCreateParams.Discount[] | undefined
  if (percentOff > 0 && stripe) {
    const stripeCoupon = await stripe.coupons.create({
      percent_off: Math.round(percentOff * 100) / 100,
      duration: 'once',
      name: couponCode ? `WITD ${couponCode}` : 'WITD discount',
    })
    discounts = [{ coupon: stripeCoupon.id }]
  }

  return {
    mode: 'payment',
    customer_email: email,
    line_items: items.map((item) => ({
      quantity: item.quantity,
      price_data: {
        currency,
        unit_amount: Math.round(item.unitPrice * 100),
        product_data: { name: `${item.name} — ${item.color} / ${item.size}` },
      },
    })),
    discounts,
    shipping_options:
      shipping > 0
        ? [{ shipping_rate_data: { type: 'fixed_amount', fixed_amount: { amount: shipping * 100, currency }, display_name: 'Standard Shipping' } }]
        : [{ shipping_rate_data: { type: 'fixed_amount', fixed_amount: { amount: 0, currency }, display_name: 'Free Shipping' } }],
    // Every country the storefront actually ships to.
    shipping_address_collection: {
      allowed_countries: [
        'CA', 'US', 'GB',
        'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU',
        'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES',
        'SE', 'IS', 'LI', 'NO', 'CH',
      ],
    },
    success_url: `${FRONTEND_URL}${storefrontPath('/order-confirmation', locale)}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${FRONTEND_URL}${storefrontPath('/cart', locale)}`,
    // Otherwise Stripe guesses from the browser, and somebody shopping in
    // French on an English phone pays on an English page.
    locale: locale ?? 'en',
    metadata: { orderId },
  }
}

const STATUS_UNKNOWN_MESSAGE = "Could not verify this order's payment status. Please try again in a moment."

type ResumeResult = { status: number; body: Record<string, unknown> }

// Coalesces concurrent resume requests for the same order (a double-click,
// or two open tabs both resuming at once) into a single actual run — the
// second caller just awaits and reuses the first caller's in-flight result
// instead of racing it with its own independent Stripe session creation,
// which could otherwise leave two payable sessions open for one order.
const inFlightResumes = new Map<string, Promise<ResumeResult>>()

async function withResumeLock(orderNumber: string, run: () => Promise<ResumeResult>): Promise<ResumeResult> {
  const existing = inFlightResumes.get(orderNumber)
  if (existing) return existing
  const promise = run().finally(() => {
    inFlightResumes.delete(orderNumber)
  })
  inFlightResumes.set(orderNumber, promise)
  return promise
}

// A customer who opened Stripe Checkout and then backed out/closed the tab
// leaves behind a `pending` order (see the comment above — it's written
// before Stripe redirect) with no way back to payment. This re-opens a fresh
// Checkout Session for that same order so "pending" in order history isn't a
// dead end — it's ownership-checked by email so one customer can't resume
// another's order by guessing an order number.
checkoutRouter.post('/checkout/resume/:orderNumber', checkoutLimiter, requireCustomer, async (req: CustomerRequest, res) => {
  const customerEmail = req.customer!.email
  const { status, body } = await withResumeLock(req.params.orderNumber, () => resumeCheckoutOrder(req.params.orderNumber, customerEmail))
  res.status(status).json(body)
})

// Re-claims a coupon code an order already recorded as applied, for a
// resumed checkout session. Returns null (dropping the coupon entirely) if
// the code no longer exists, or if it's genuinely held by someone else now
// and markUsed (an atomic "UPDATE ... WHERE used = false") fails to claim
// it back — see the long comment at the call site for why a previously-
// applied coupon can't just be trusted to still be "ours".
async function reclaimCouponForResume(
  code: string | null,
  email: string | undefined,
): Promise<{ code: string; percentOff: number } | null> {
  if (!code || !email) return null
  const existing = await couponRepository.findByCode(code)
  if (!existing) return null
  const alreadyMine = existing.used && existing.usedByEmail?.toLowerCase() === email.toLowerCase()
  if (alreadyMine) return { code, percentOff: existing.percentOff }
  const claimed = await couponRepository.markUsed(code, email)
  return claimed ? { code, percentOff: existing.percentOff } : null
}

async function resumeCheckoutOrder(orderNumber: string, customerEmail: string): Promise<ResumeResult> {
  try {
    if (!isStripeConfigured || !stripe) {
      return { status: 503, body: { error: 'Stripe is not connected yet.' } }
    }

    const order = await orderRepository.findByOrderNumber(orderNumber)
    if (!order || order.customer.email?.toLowerCase() !== customerEmail.toLowerCase()) {
      return { status: 404, body: { error: 'Order not found.' } }
    }
    if (order.paymentStatus !== 'pending') {
      return { status: 400, body: { error: 'This order has already been paid or is no longer payable.' } }
    }
    // A pending order from before checkout switched to CAD-only (see
    // the CAD note above) has its item prices in whatever
    // currency was active then — buildSessionParams would now charge that
    // same number as CAD, which is wrong for a USD/EUR-priced old order.
    // Safer to ask for a fresh cart than risk an incorrect charge.
    if (order.currency !== 'CAD') {
      return { status: 400, body: { error: 'This order is outdated — please add these items to your cart again to check out.' } }
    }

    // The old session this order still points at may already be paid (a
    // webhook just hasn't landed yet, or the customer still has that tab
    // open) — opening a second payable session here without checking would
    // risk charging the customer twice for the same order. Check its live
    // status at Stripe first, and retire it if it's still open so the old
    // Checkout link can never be completed later (see webhooks.ts's
    // checkout.session.expired handler for why that's safe for any coupon
    // tied to this order — it only releases a coupon for the session that's
    // still the order's *current* one, which this one no longer will be).
    if (order.stripeSessionId) {
      try {
        const oldSession = await stripe.checkout.sessions.retrieve(order.stripeSessionId)
        if (oldSession.payment_status === 'paid' || oldSession.status === 'complete') {
          return { status: 409, body: { error: 'This order has already been paid — refresh your order history in a moment.' } }
        }
        if (oldSession.status === 'open') {
          // Expiring the old session fires Stripe's checkout.session.expired
          // webhook almost immediately, which can land and finish before
          // the orderRepository.update(...stripeSessionId) success path
          // below ever runs — so that webhook can still see this order's
          // *old* session id and release any coupon tied to it, even though
          // this resume is just about to reuse that exact coupon. Rather
          // than chase that timing (stripeSessionId is NOT NULL + UNIQUE in
          // Postgres, so there's no safe placeholder to point it at in the
          // meantime), the coupon is claimed twice below: once to price the
          // new session, and once more after the new session id is stored,
          // when the webhook can no longer match this order and release it.
          try {
            await stripe.checkout.sessions.expire(order.stripeSessionId)
          } catch (expireErr) {
            // The most likely cause of expire() itself failing: the session
            // moved out of "open" in the gap between the retrieve() above and
            // this call — i.e. the customer paid in that exact instant, and
            // Stripe now refuses to expire an already-completed session. Our
            // own database's paymentStatus can't be trusted to catch this —
            // the webhook for that payment may not have landed/finished
            // processing yet, so freshOrder.paymentStatus below could still
            // read 'pending' even though Stripe already has real money.
            // Re-retrieve from Stripe itself to find out for certain.
            console.error(`Could not expire old Stripe session for order ${order.id}`, expireErr)
            try {
              const recheck = await stripe.checkout.sessions.retrieve(order.stripeSessionId)
              if (recheck.payment_status === 'paid' || recheck.status === 'complete') {
                return { status: 409, body: { error: 'This order has already been paid — refresh your order history in a moment.' } }
              }
              // Still open means the old link can still be paid, so a second
              // one would put two payable sessions on the same order.
              if (recheck.status === 'open') {
                return { status: 503, body: { error: STATUS_UNKNOWN_MESSAGE } }
              }
            } catch (recheckErr) {
              // Genuinely unknown status now — refuse to issue a second
              // payable session rather than risk a double charge on an order
              // that may have just been paid.
              console.error(`Could not re-check old Stripe session status for order ${order.id}`, recheckErr)
              return { status: 503, body: { error: STATUS_UNKNOWN_MESSAGE } }
            }
          }
        }
      } catch (err) {
        // Not knowing whether the old session was paid is exactly the case
        // where opening another one risks charging the customer twice.
        console.error(`Could not check old Stripe session for order ${order.id}`, err)
        return { status: 503, body: { error: STATUS_UNKNOWN_MESSAGE } }
      }
    }

    // Re-read after the check/expire above — a webhook for the old
    // session's payment could have landed in that brief window, and a
    // customer who just paid must never get a second payable session.
    const freshOrder = await orderRepository.findById(order.id)
    if (!freshOrder || freshOrder.paymentStatus !== 'pending') {
      return { status: 400, body: { error: 'This order has already been paid or is no longer payable.' } }
    }

    // The order's coupon(s) may have been silently released since this order
    // was created — most commonly by the checkout.session.expired webhook's
    // coupon-release logic (see webhooks.ts), including the exact race this
    // comment used to warn about: expire() above can trigger that webhook
    // almost immediately, and it can be processed before the
    // orderRepository.update(...stripeSessionId) a few lines below ever
    // runs, so it still sees this order's *old* session id and releases the
    // coupon anyway. A released coupon is available to anyone, so this
    // resumed session must not just assume it's still "ours" — reclaim it
    // the same way the original checkout did, and only honor the discount
    // for whichever code(s) that actually succeeds for.
    const [primaryCoupon, secondaryCoupon] = await Promise.all([
      reclaimCouponForResume(freshOrder.couponCode, freshOrder.customer.email),
      reclaimCouponForResume(freshOrder.secondaryCouponCode, freshOrder.customer.email),
    ])
    const combinedPercentOff = (primaryCoupon?.percentOff ?? 0) + (secondaryCoupon?.percentOff ?? 0)
    const couponLabel = [primaryCoupon?.code, secondaryCoupon?.code].filter(Boolean).join('+') || null

    // If a coupon dropped out (someone else claimed it in the gap), the
    // order's own recorded discount/total must reflect what will actually
    // be charged — same formula used at original order creation.
    if ((primaryCoupon?.code ?? null) !== freshOrder.couponCode || (secondaryCoupon?.code ?? null) !== freshOrder.secondaryCouponCode) {
      const discount = combinedPercentOff > 0 ? Math.round(freshOrder.subtotal * (combinedPercentOff / 100) * 100) / 100 : 0
      await orderRepository.update(freshOrder.id, {
        couponCode: primaryCoupon?.code ?? null,
        secondaryCouponCode: secondaryCoupon?.code ?? null,
        discount,
        total: freshOrder.subtotal - discount + freshOrder.shipping,
      })
      freshOrder.couponCode = primaryCoupon?.code ?? null
      freshOrder.secondaryCouponCode = secondaryCoupon?.code ?? null
      freshOrder.discount = discount
      freshOrder.total = freshOrder.subtotal - discount + freshOrder.shipping
    }

    const session = await stripe.checkout.sessions.create(
      await buildSessionParams({
        items: freshOrder.items,
        shipping: freshOrder.shipping,
        email: freshOrder.customer.email,
        orderId: freshOrder.id,
        percentOff: combinedPercentOff,
        couponCode: couponLabel,
        locale: freshOrder.locale,
      }),
    )

    await orderRepository.update(freshOrder.id, { stripeSessionId: session.id })

    // The old session's expired webhook may have released a coupon after it
    // was claimed above but before the line above stored the new session id.
    // From here on it can't, so this second claim is final. Losing it means
    // someone else took the code in between: withdraw the discounted session
    // rather than let one single-use code pay for two orders.
    const stillHeld = await Promise.all(
      [primaryCoupon, secondaryCoupon].map((c) => (c ? reclaimCouponForResume(c.code, freshOrder.customer.email) : true)),
    )
    if (stillHeld.some((held) => !held)) {
      await stripe.checkout.sessions.expire(session.id)
      return { status: 409, body: { error: 'Your discount code is no longer available. Please try again to continue without it.' } }
    }

    return { status: 200, body: { url: session.url } }
  } catch (err) {
    console.error('resume-checkout failed', err)
    return { status: 500, body: { error: 'Could not resume checkout. Please try again.' } }
  }
}
