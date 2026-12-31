export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

export type FulfillmentStatus =
  | 'pending'
  | 'submitted'
  | 'in_production'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'failed'

export interface OrderItem {
  productId: string
  name: string
  size: string
  color: string
  quantity: number
  unitPrice: number // dollars, validated server-side at order-creation time
  image?: string // snapshot of the product's photo at order time, for receipts/emails
}

export interface ShippingAddress {
  name?: string
  line1?: string
  line2?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
}

// The site's locale at checkout time — not the customer's shipping country
// or card, just which language version of the site they placed the order
// from. Drives which language every order-lifecycle email goes out in (see
// server/src/lib/email.ts). Defaults to 'en' for anything created before
// this field existed.
export type OrderLocale = 'en' | 'fr' | 'de' | 'es'

// Which marketing channel this order is attributed to, resolved once at
// checkout-session-creation time (see lib/traffic.ts resolveSource) and
// never changed afterwards. 'direct' covers no-referrer/no-tag visits;
// 'other' covers a ?s=/utm_source= value outside the known list.
export type OrderSource =
  | 'ig'
  | 'tt'
  | 'yt'
  | 'fb'
  | 'th'
  | 'pin'
  | 'x'
  | 'snap'
  | 'dc'
  | 'em'
  | 'google'
  | 'search'
  | 'direct'
  | 'other'

export interface Order {
  id: string
  orderNumber: string
  stripeSessionId: string
  // Set from the Checkout Session once payment completes (see
  // routes/webhooks.ts) — the one identifier a later `charge.refunded` event
  // shares with this order, since a refund's payload never carries the
  // Checkout Session id back.
  stripePaymentIntentId: string | null
  // utm_* tags of the link the visit began with (lib/traffic.ts), if any.
  campaign?: Record<string, string> | null
  paymentStatus: PaymentStatus
  fulfillmentStatus: FulfillmentStatus
  locale: OrderLocale
  customer: { email?: string }
  items: OrderItem[]
  subtotal: number
  discount: number
  couponCode: string | null
  // A second, different-kind coupon stacked on top of the first (see
  // models/Coupon.ts's CouponKind) — e.g. the homepage game's 20% code
  // together with a newsletter welcome 15% code on the same first order.
  // null on every order that only ever used one code or none.
  secondaryCouponCode: string | null
  shipping: number
  tax: number
  total: number
  currency: string
  shippingAddress: ShippingAddress | null
  createdAt: string
  updatedAt: string
  fulfillmentProvider: 'printful' | 'printify' | 'mock' | null
  fulfillmentOrderId: string | null
  trackingNumber: string | null
  trackingUrl: string | null
  discordVerifiedAt: string | null
  source: OrderSource
  // Populated when a checkout.session.completed webhook reports a *different*
  // payment_intent for an order already marked paid — i.e. a genuinely
  // separate successful charge, not just a redelivered/retried webhook for
  // the same one (see routes/webhooks.ts). Never auto-refunded: this is
  // purely a flag for a human to notice in the admin panel and decide what
  // to do. Empty on every normal order.
  duplicatePaymentIntentIds: string[]
}
