import { asyncRouter } from '../lib/asyncRouter.js'
import rateLimit from 'express-rate-limit'
import { orderRepository } from '../data/db.js'
import { isDiscordConfigured, signOrderState, buildAuthorizeUrl } from '../lib/discord.js'
import { CONTACT_EMAIL } from '../lib/contact.js'
import { loadMerchandising } from './merchandising.js'
import { rateLimitKey } from '../lib/rateLimit.js'

export const ordersRouter = asyncRouter()

// Unauthenticated, matches by order number + email — the order number has
// real entropy (WITD- plus 6 chars from a 31-char alphabet, see
// lib/orderNumber.ts) so this isn't realistically brute-forceable, but
// every other unauthenticated endpoint in this app gets a limiter too; no
// reason to leave this one as the exception.
const verifyPurchaseLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
})

// Used by the order-confirmation page (redirected here from Stripe with
// ?session_id=...) to show the customer's order number — needed later to
// verify their purchase for Discord access.
ordersRouter.get('/orders/:sessionId', async (req, res) => {
  const order = await orderRepository.findByStripeSessionId(req.params.sessionId)
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' })
  }
  res.json({
    orderNumber: order.orderNumber,
    paymentStatus: order.paymentStatus,
    total: order.total,
    currency: order.currency,
    items: order.items.map((i) => ({ id: i.productId, quantity: i.quantity, price: i.unitPrice })),
  })
})

// Purchase verification for Discord access. Matches order number + email
// against a *paid* order and, once, exchanges that proof for a single-use
// invite. Errors are intentionally generic (no distinction between "no such
// order" and "wrong email") so this can't be used to enumerate order
// numbers or probe which email a given order used.
ordersRouter.post('/verify-purchase', verifyPurchaseLimiter, async (req, res) => {
  const orderNumber = String(req.body?.orderNumber ?? '').trim()
  const email = String(req.body?.email ?? '').trim().toLowerCase()

  if (!orderNumber || !email) {
    return res.status(400).json({ error: 'Enter both your order number and email.' })
  }

  const order = await orderRepository.findByOrderNumber(orderNumber)
  const orderEmail = order?.customer.email?.trim().toLowerCase()

  if (!order || order.paymentStatus !== 'paid' || order.fulfillmentStatus === 'cancelled' || orderEmail !== email) {
    return res.status(404).json({ error: "We couldn't find a matching paid order. Double-check both fields." })
  }

  if (order.discordVerifiedAt) {
    return res.status(409).json({
      error: `This order has already been verified. Lost your invite? Contact us at ${CONTACT_EMAIL}.`,
    })
  }

  // How long an order opens the door is the owner's choice (Admin > Content).
  const { days } = (await loadMerchandising()).communityAccess
  if (days > 0 && Date.now() - Date.parse(order.createdAt) > days * 24 * 60 * 60 * 1000) {
    return res.status(410).json({ error: 'The time to join with this order has passed.' })
  }

  if (!isDiscordConfigured) {
    return res.status(503).json({
      error: "Your purchase is verified, but community access isn't open yet — check back soon.",
    })
  }

  // The actual join + role grant happens in the OAuth callback
  // (routes/discordAuth.ts) once the customer approves on Discord's side —
  // this just proves the order is real and hands back where to send them.
  const state = signOrderState(order.id)
  res.json({ authorizeUrl: buildAuthorizeUrl(state) })
})
