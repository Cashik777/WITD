import { asyncRouter } from '../lib/asyncRouter.js'
import type { Request } from 'express'
import { createHmac, timingSafeEqual } from 'crypto'
import type Stripe from 'stripe'
import { stripe, isStripeConfigured } from '../lib/stripe.js'
import { orderRepository } from '../data/db.js'
import { couponRepository } from '../data/couponsDb.js'
import { productRepository } from '../data/productsDb.js'
import { getFulfillmentProvider } from '../lib/fulfillment/index.js'
import { sendOrderConfirmationEmail, sendInProductionEmail, sendShippingNotificationEmail, sendDeliveredEmail } from '../lib/email.js'
import { registerTracking } from '../lib/aftership.js'
import { fromPrintfulExternalId } from '../lib/fulfillment/printfulExternalId.js'
import { trafficRepository } from '../data/trafficDb.js'
import { customerRepository } from '../data/customersDb.js'
import type { VerificationEmailStatus } from '../models/Customer.js'
import type { Order } from '../models/Order.js'
import { isDiscordConfigured, removeMemberRole } from '../lib/discord.js'
import { loadMerchandising } from './merchandising.js'

// A piece that was given back no longer opens the community, if the owner
// decided so (Admin > Content). The refund itself has happened either way, so
// a failure here is only written down.
async function closeCommunityAccess(order: Order): Promise<void> {
  try {
    if (!isDiscordConfigured || !(await loadMerchandising()).communityAccess.endsWithRefund) return
    const account = await orderRepository.discordAccountOnlyFrom(order.id)
    if (account) await removeMemberRole(account)
  } catch (err) {
    console.error(`Could not close community access for ${order.orderNumber}`, err)
  }
}


export const webhookRouter = asyncRouter()

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

// Cheap in-process duplicate-delivery guard. Not durable across restarts —
// the real idempotency guarantee is the `paymentStatus !== 'paid'` check
// below, which survives restarts because it reads from orderRepository.
const seenEventIds = new Set<string>()

// Mounted with express.raw() in index.ts — Stripe's signature check needs
// the exact raw request body, which a JSON-parsing body parser would break.
webhookRouter.post('/stripe', async (req: Request, res) => {
  if (!isStripeConfigured || !stripe) {
    return res.status(503).send('Stripe is not configured.')
  }
  if (!webhookSecret) {
    console.error('STRIPE_WEBHOOK_SECRET is not set — refusing to process unverified webhook events.')
    return res.status(503).send('Webhook secret not configured.')
  }

  const signature = req.headers['stripe-signature']
  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(req.body, signature as string, webhookSecret)
  } catch (err) {
    console.error('Stripe webhook signature verification failed', err)
    return res.status(400).send('Invalid signature.')
  }

  // Idempotency guard #1 — duplicate delivery of the same event id. Added
  // *before* processing so two genuinely concurrent deliveries of the same
  // event can't both slip through the gap before either has written
  // anything (Set.add is synchronous, so there's no await between the check
  // and the add for a second delivery to race into). Removed again in the
  // catch block below: if processing actually fails, this must not block a
  // later retry of the *same* event id from Stripe, or a failed attempt
  // would permanently wedge the order at "no action taken" forever (Stripe
  // would keep retrying, but every retry would be short-circuited to
  // "Already processed" right here before ever touching the order again).
  if (seenEventIds.has(event.id)) {
    return res.status(200).send('Already processed.')
  }
  seenEventIds.add(event.id)

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as {
        id: string
        payment_status: string
        payment_intent?: string | null
        customer_details?: { email?: string }
        shipping_details?: {
          name?: string
          address?: { line1?: string; line2?: string; city?: string; state?: string; postal_code?: string; country?: string }
        }
        metadata?: { orderId?: string }
      }

      // /checkout/resume (routes/checkout.ts) opens a fresh Checkout Session
      // for a pending order and overwrites order.stripeSessionId with the
      // new one — so a completed-payment webhook for the *old* session (a
      // customer who still had that tab open, or paid it a moment before the
      // new one was created) would no longer find the order by session id.
      // The order's own id is also carried in the session's metadata from
      // creation (see buildSessionParams) and never changes, so fall back to
      // that rather than silently dropping a real payment.
      let order = await orderRepository.findByStripeSessionId(session.id)
      if (!order && session.metadata?.orderId) {
        order = await orderRepository.findById(session.metadata.orderId)
      }
      if (!order) {
        console.error(`Webhook for unknown session ${session.id} — no matching order.`)
        return res.status(200).send('No matching order — ignored.')
      }

      // Idempotency guard #2 — the durable one. If this order was already
      // marked paid AND fulfillment was already attempted (submitted,
      // failed, or further along), there's truly nothing left to do.
      //
      // "paid" alone is NOT enough to skip on, though: an earlier attempt
      // at this same event could have marked the order paid and then died
      // before ever reaching the fulfillment step below (a thrown error
      // anywhere between the paymentStatus update and provider.createOrder
      // — findById on a flaky DB connection, a process restart, anything).
      // That left a real paid order stuck at fulfillmentStatus 'pending'
      // forever, because every retry used to bail out right here before
      // ever trying fulfillment again. fulfillmentStatus still being
      // 'pending' (its untouched initial value) is the durable signal that
      // provider.createOrder was never actually attempted — resume at that
      // step below instead of re-doing (and double-counting) the
      // payment-marking and traffic-attribution steps that already
      // succeeded. This is read fresh from the order on every delivery, so
      // it resumes correctly even if the server restarted between the two
      // steps.
      const alreadySettled = order.paymentStatus === 'paid' || order.paymentStatus === 'refunded'

      // A real second charge shows up as a *different* payment_intent than
      // the one already recorded; a redelivered event carries the same one.
      // Flag it for a human in the admin panel, never auto-refund.
      if (
        alreadySettled &&
        session.payment_status === 'paid' &&
        session.payment_intent &&
        session.payment_intent !== order.stripePaymentIntentId &&
        !order.duplicatePaymentIntentIds.includes(session.payment_intent)
      ) {
        console.error(
          `DUPLICATE PAYMENT for order ${order.id} (${order.orderNumber}): new payment_intent ` +
            `${session.payment_intent} differs from the already-recorded ${order.stripePaymentIntentId}. ` +
            'No refund issued automatically — flagged for manual review.',
        )
        await orderRepository.update(order.id, {
          duplicatePaymentIntentIds: [...order.duplicatePaymentIntentIds, session.payment_intent],
        })
      }

      // A refunded order must never be revived: a late redelivery of its
      // original payment event would otherwise mark it paid and print it.
      if (order.paymentStatus === 'refunded' || (order.paymentStatus === 'paid' && order.fulfillmentStatus !== 'pending')) {
        return res.status(200).send('Order already settled — skipped.')
      }

      let paidOrder = order
      if (order.paymentStatus !== 'paid') {
        if (session.payment_status !== 'paid') {
          return res.status(200).send('Payment not completed — no action taken.')
        }

        const addr = session.shipping_details?.address
        const updated = await orderRepository.update(order.id, {
          paymentStatus: 'paid',
          stripePaymentIntentId: session.payment_intent ?? null,
          // Stripe always collects an email on its hosted checkout page, even
          // when we didn't pre-fill one — this is the authoritative address to
          // store, since it's what the customer will later prove ownership
          // with (see verify-purchase in routes/orders.ts).
          customer: { email: session.customer_details?.email ?? order.customer.email },
          shippingAddress: addr
            ? {
                name: session.shipping_details?.name,
                line1: addr.line1,
                line2: addr.line2,
                city: addr.city,
                state: addr.state,
                postalCode: addr.postal_code,
                country: addr.country,
              }
            : null,
        })
        if (!updated) {
          console.error(`Order ${order.id} vanished mid-update — skipping fulfillment.`)
          return res.status(200).send('Order update failed — skipped fulfillment.')
        }
        paidOrder = updated

        // Attribution: counted exactly once, right here, inside the same
        // paymentStatus!=='paid' branch above that makes this idempotent
        // against a retried webhook delivery. Dated by when the order was
        // actually placed (checkout-session creation), not by whenever
        // Stripe happened to deliver this webhook.
        try {
          await trafficRepository.recordOrder({
            date: paidOrder.createdAt.slice(0, 10),
            source: paidOrder.source,
            items: paidOrder.items,
            total: paidOrder.total,
            currency: paidOrder.currency,
          })
        } catch (trafficErr) {
          console.error(`Traffic attribution recording failed for order ${order.id}`, trafficErr)
        }

        // Same reasoning as fulfillment below: payment already succeeded, so
        // a failed email send must never throw (which would make Stripe
        // retry the whole webhook and resubmit fulfillment).
        try {
          await sendOrderConfirmationEmail(paidOrder)
        } catch (emailErr) {
          console.error(`Order confirmation email failed for order ${order.id}`, emailErr)
        }
      }

      // --- Trigger fulfillment ONLY after confirmed payment. Never earlier. ---
      const firstProduct = await productRepository.findById(paidOrder.items[0].productId)
      const providerName = firstProduct?.fulfillmentProvider ?? 'mock'
      const provider = getFulfillmentProvider(providerName)

      try {
        const result = await provider.createOrder(paidOrder)
        await orderRepository.update(order.id, {
          fulfillmentProvider: provider.name,
          fulfillmentOrderId: result.fulfillmentOrderId,
          fulfillmentStatus: result.status === 'submitted' ? 'submitted' : 'failed',
        })
      } catch (fulfillmentErr) {
        // Payment already succeeded — never lose that fact even if
        // fulfillment submission fails. Log and mark for manual retry
        // instead of throwing, which would make Stripe re-send the webhook.
        console.error(`Fulfillment submission failed for order ${order.id}`, fulfillmentErr)
        await orderRepository.update(order.id, { fulfillmentStatus: 'failed' })
      }
    }

    if (event.type === 'checkout.session.expired') {
      // A customer who opened Checkout and never paid — Stripe expires the
      // session (24h by default) and tells us here. The coupon code(s)
      // claimed at session-creation time (markUsed in routes/checkout.ts)
      // were never actually spent on anything; give them back so the
      // customer isn't punished for abandoning checkout. A re-check against
      // its own expiresAt still applies on the next attempt (validateCoupon),
      // so a 'game' coupon that's since passed its own 1hr lifetime stays
      // correctly rejected regardless of this release.
      const session = event.data.object as { id: string; metadata?: { orderId?: string } }
      let order = await orderRepository.findByStripeSessionId(session.id)
      if (!order && session.metadata?.orderId) {
        order = await orderRepository.findById(session.metadata.orderId)
      }
      // The stripeSessionId equality check matters: /checkout/resume
      // replaces a pending order's session with a new one and explicitly
      // expires the old one at Stripe (see routes/checkout.ts) — that
      // deliberate expiry must NOT release the coupon out from under a
      // customer who is actively paying via the *new* session right now.
      // Only release when the expiring session is still the order's current
      // one and nothing has been paid yet.
      if (order && order.paymentStatus === 'pending' && order.stripeSessionId === session.id) {
        if (order.couponCode) await couponRepository.release(order.couponCode)
        if (order.secondaryCouponCode) await couponRepository.release(order.secondaryCouponCode)
      }
    }

    if (event.type === 'charge.refunded') {
      const charge = event.data.object as {
        payment_intent?: string | null
        refunded: boolean
      }

      if (charge.payment_intent) {
        const order = await orderRepository.findByPaymentIntentId(charge.payment_intent)
        // Only a full refund (charge.refunded === true) flips paymentStatus —
        // a partial refund leaves it 'paid', since the order itself wasn't
        // cancelled. Nothing in this codebase tracks partial-refund amounts
        // yet; this only needs to catch the full-refund case admins care
        // about (see AdminOrders.tsx's "needs attention" treatment of
        // fulfillmentStatus, which this intentionally doesn't touch).
        if (order && charge.refunded && order.paymentStatus !== 'refunded') {
          await orderRepository.update(order.id, { paymentStatus: 'refunded' })
          await closeCommunityAccess(order)
        }
      }
    }

    res.status(200).send('OK')
  } catch (err) {
    console.error('Webhook handling failed', err)
    // Let a genuine Stripe retry of this same event actually reprocess it —
    // see the comment on guard #1 above. Whatever step actually succeeded
    // before the failure stays done (e.g. the order may already be marked
    // paid); the durable paymentStatus!=='paid' guard makes a reprocessed
    // attempt safe either way.
    seenEventIds.delete(event.id)
    res.status(500).send('Internal error.')
  }
})

// Mounted under the same /api/webhooks express.raw() middleware as the
// Stripe route above (see index.ts) — Printful's payload is JSON too, so it
// just needs a manual JSON.parse of the raw buffer. Printful's legacy
// store-webhooks API doesn't sign requests the way Stripe does, so there's
// no signature to verify; the only thing that gates an update is matching a
// real order by the external_id we set at submission time (see
// PrintfulProvider.createOrder), which an outside caller can't guess.
webhookRouter.post('/printful', async (req: Request, res) => {
  let payload: {
    type?: string
    data?: {
      order?: { external_id?: string; status?: string }
      shipment?: { tracking_number?: string; tracking_url?: string; carrier?: string }
    }
  }
  try {
    payload = JSON.parse(req.body.toString('utf8'))
  } catch {
    return res.status(400).send('Invalid JSON.')
  }

  const externalId = payload.data?.order?.external_id
  if (!externalId) {
    return res.status(200).send('No external_id — ignored.')
  }

  // PrintfulProvider.createOrder strips the hyphens from our order id before
  // sending it as external_id (Printful's 32-char limit — see
  // printfulExternalId.ts) — reverse that to look the order back up by its
  // real id.
  const order = await orderRepository.findById(fromPrintfulExternalId(externalId))
  if (!order) {
    console.error(`Printful webhook for unknown order ${externalId} — ignored.`)
    return res.status(200).send('No matching order — ignored.')
  }

  try {
    if (payload.type === 'package_shipped') {
      const shipment = payload.data?.shipment
      const alreadyShipped = order.fulfillmentStatus === 'shipped'
      const updated = await orderRepository.update(order.id, {
        fulfillmentStatus: 'shipped',
        trackingNumber: shipment?.tracking_number ?? null,
        trackingUrl: shipment?.tracking_url ?? null,
      })
      // Only notify on the first shipped transition — Printful can resend a
      // webhook delivery, and that must not re-email the customer.
      if (!alreadyShipped && updated) {
        try {
          await sendShippingNotificationEmail(updated)
        } catch (emailErr) {
          console.error(`Shipping notification email failed for order ${order.id}`, emailErr)
        }
        // Hand the tracking number to AfterShip so it can watch the carrier
        // and tell us (via the /aftership route below) when it's actually
        // delivered — Printful itself never knows that part. A no-op if
        // AFTERSHIP_API_KEY isn't set yet.
        if (shipment?.tracking_number) {
          try {
            await registerTracking(shipment.tracking_number, shipment.carrier)
          } catch (trackingErr) {
            console.error(`AfterShip tracking registration failed for order ${order.id}`, trackingErr)
          }
        }
      }
    } else if (payload.type === 'order_failed') {
      await orderRepository.update(order.id, { fulfillmentStatus: 'failed' })
    } else if (payload.type === 'order_canceled') {
      await orderRepository.update(order.id, { fulfillmentStatus: 'cancelled' })
    } else if (payload.type === 'order_updated' && payload.data?.order?.status === 'inprocess') {
      // Printful's own order.status (draft/pending/inprocess/onhold/partial/
      // fulfilled/canceled/failed) — "inprocess" is the closest real signal
      // to "now being made." No dedicated webhook event exists for this, so
      // order_updated plus this status check is the only way to catch it.
      const alreadyInProduction = order.fulfillmentStatus === 'in_production'
      const updated = await orderRepository.update(order.id, { fulfillmentStatus: 'in_production' })
      if (!alreadyInProduction && updated) {
        try {
          await sendInProductionEmail(updated)
        } catch (emailErr) {
          console.error(`In-production notification email failed for order ${order.id}`, emailErr)
        }
      }
    }
  } catch (err) {
    // Never throw here: an unhandled error would surface as a 500, and
    // Printful retries failed webhook deliveries — better to log and accept
    // the delivery than risk duplicate side effects downstream.
    console.error(`Failed to apply Printful webhook (${payload.type}) for order ${order.id}`, err)
  }

  res.status(200).send('OK')
})

const aftershipWebhookSecret = process.env.AFTERSHIP_WEBHOOK_SECRET

// Mounted under the same /api/webhooks express.raw() middleware. AfterShip
// fires this whenever a carrier status changes for a tracking number we
// registered in the package_shipped handler above — "Delivered" is the one
// status this whole file cares about; everything else (InTransit,
// OutForDelivery, etc.) is deliberately ignored, matching "don't build
// unused state" elsewhere in this codebase. Matched to an order by
// trackingNumber rather than any AfterShip-side id, since that's the only
// identifier both sides agree on.
webhookRouter.post('/aftership', async (req: Request, res) => {
  // Every notification is signed with the webhook secret shown in
  // AfterShip's dashboard (Settings -> Webhooks) — base64(HMAC-SHA256(raw
  // body, secret)) in the aftership-hmac-sha256 header. timingSafeEqual
  // needs equal-length buffers, so a length mismatch is checked first
  // rather than letting it throw.
  if (aftershipWebhookSecret) {
    const signature = req.headers['aftership-hmac-sha256']
    const expected = createHmac('sha256', aftershipWebhookSecret).update(req.body).digest('base64')
    const actual = Buffer.from(typeof signature === 'string' ? signature : '', 'utf8')
    const expectedBuf = Buffer.from(expected, 'utf8')
    if (actual.length !== expectedBuf.length || !timingSafeEqual(actual, expectedBuf)) {
      console.error('AfterShip webhook signature verification failed')
      return res.status(400).send('Invalid signature.')
    }
  }

  let payload: { msg?: { tracking_number?: string; tag?: string } }
  try {
    payload = JSON.parse(req.body.toString('utf8'))
  } catch {
    return res.status(400).send('Invalid JSON.')
  }

  const trackingNumber = payload.msg?.tracking_number
  if (!trackingNumber || payload.msg?.tag !== 'Delivered') {
    return res.status(200).send('Not a delivered update — ignored.')
  }

  const order = await orderRepository.findByTrackingNumber(trackingNumber)
  if (!order) {
    console.error(`AfterShip webhook for unknown tracking number ${trackingNumber} — ignored.`)
    return res.status(200).send('No matching order — ignored.')
  }

  if (order.fulfillmentStatus !== 'delivered') {
    const updated = await orderRepository.update(order.id, { fulfillmentStatus: 'delivered' })
    if (updated) {
      try {
        await sendDeliveredEmail(updated)
      } catch (emailErr) {
        console.error(`Delivered notification email failed for order ${order.id}`, emailErr)
      }
    }
  }

  res.status(200).send('OK')
})

const resendWebhookSecret = process.env.RESEND_WEBHOOK_SECRET

// Resend signs webhooks the Svix way: secret is "whsec_" + base64(key bytes),
// and the signed content is "{svix-id}.{svix-timestamp}.{raw body}" — HMAC-
// SHA256 of that, base64-encoded, compared against the svix-signature header
// (space-separated "v1,<sig>" entries; Resend only ever sends one, but the
// format allows for key rotation overlap, so check all of them).
function verifyResendSignature(req: Request, secret: string): boolean {
  const id = req.headers['svix-id']
  const timestamp = req.headers['svix-timestamp']
  const signatureHeader = req.headers['svix-signature']
  if (typeof id !== 'string' || typeof timestamp !== 'string' || typeof signatureHeader !== 'string') return false

  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ''), 'base64')
  const signedContent = `${id}.${timestamp}.${(req.body as Buffer).toString('utf8')}`
  const expected = createHmac('sha256', secretBytes).update(signedContent).digest('base64')
  const expectedBuf = Buffer.from(expected, 'utf8')

  return signatureHeader.split(' ').some((entry) => {
    const sig = entry.split(',')[1]
    if (!sig) return false
    const actualBuf = Buffer.from(sig, 'utf8')
    return actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf)
  })
}

const RESEND_EVENT_TO_STATUS: Record<string, VerificationEmailStatus> = {
  'email.delivered': 'delivered',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
}

// Fires for EVERY email this store sends (verification codes, order
// confirmations, shipping notices, …) — not just verification codes. Only
// the admin Customers tab cares about delivery status right now, and that's
// matched purely by verificationEmailId, so an event for any other kind of
// email (no customer row has that id on file) is a harmless no-op below.
webhookRouter.post('/resend', async (req: Request, res) => {
  if (resendWebhookSecret && !verifyResendSignature(req, resendWebhookSecret)) {
    console.error('Resend webhook signature verification failed')
    return res.status(400).send('Invalid signature.')
  }

  let payload: { type?: string; data?: { email_id?: string } }
  try {
    payload = JSON.parse((req.body as Buffer).toString('utf8'))
  } catch {
    return res.status(400).send('Invalid JSON.')
  }

  const status = payload.type ? RESEND_EVENT_TO_STATUS[payload.type] : undefined
  const emailId = payload.data?.email_id
  if (status && emailId) {
    await customerRepository.setVerificationEmailStatusByEmailId(emailId, status)
  }

  res.status(200).send('OK')
})
