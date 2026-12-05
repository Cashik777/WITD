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
  returnWindowDays: 14,
  fulfillmentDaysMin: 3,
  fulfillmentDaysMax: 5,
  shipsTo: 'Canada, USA & Europe',
}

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
