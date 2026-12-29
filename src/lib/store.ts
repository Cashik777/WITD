// Single source of truth for storewide commerce policy. Shipping, returns,
// and fulfillment copy should always read from here rather than being
// restated (and risking drift) on individual pages.
//
// CAD only, always — Stripe only ever charges CAD (see
// server/src/routes/checkout.ts, which has the same policy and the same
// reasoning), regardless of which currency a shopper is browsing in.
// Checked against real Printful /orders/estimate-costs calls across CA/US/
// DE/IS and 1-20 units, same-product and mixed carts: real cost ran
// $6.59-$25.59 CAD for every realistic cart (1-10 items), so $30 flat /
// free over $150 comfortably covers it — a single-product order of ~20+
// units is the one case that can exceed $30 in real cost, and the
// per-order margin at that volume absorbs it.
const SHIPPING_POLICY = { shippingFlatRate: 30, freeShippingThreshold: 150 }

export const store = {
  // Every product is print-on-demand via Printful, and Printful's own
  // policy (confirmed directly against their help center, 2026-12-28)
  // never covers sizing, color, or change-of-mind — only a damaged,
  // defective, or misprinted item, claimed within 30 days of delivery,
  // gets a free reshipment/refund from them. This window is WITD's
  // customer-facing claim deadline for that same damage/defect/misprint
  // case, kept comfortably inside Printful's 30-day cutoff so there's
  // always time left to file the matching Printful claim. It is not a
  // general "change your mind" return window — WITD has no return address
  // and no way to recover cost on a reprinted garment, so that's
  // deliberately not offered (see 2026-12-28 decision above the policy
  // copy in src/i18n/locales/*.json).
  returnWindowDays: 14,
  fulfillmentDaysMin: 3,
  fulfillmentDaysMax: 5,
}

export const CONTACT_EMAIL = 'hello@wakeinthedream.com'

export function shippingPolicy() {
  return SHIPPING_POLICY
}

export function calculateShipping(cadSubtotal: number): number {
  if (cadSubtotal <= 0) return 0
  return cadSubtotal >= SHIPPING_POLICY.freeShippingThreshold ? 0 : SHIPPING_POLICY.shippingFlatRate
}

export function amountToFreeShipping(cadSubtotal: number): number {
  return Math.max(0, SHIPPING_POLICY.freeShippingThreshold - cadSubtotal)
}
