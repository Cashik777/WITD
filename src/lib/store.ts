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
// server/src/lib/shipping.ts holds the numbers that are actually charged;
// commerce.test.ts checks that both say the same.
const SHIPPING_POLICY = { shippingFlatRate: 30, freeShippingThreshold: 150 }

export const store = {
  // How long a customer has to ask for a return, counted from delivery. Who
  // pays the return postage is decided case by case (owner, 2026-12-30), and
  // the customer is told before sending anything: never write "free returns".
  returnWindowDays: 14,
  fulfillmentDaysMin: 3,
  fulfillmentDaysMax: 5,
  // Days on the road once a parcel has left, as Printful's own rate estimates
  // gave them on 2026-12-30 (Toronto; New York; Berlin, Paris, Madrid, London,
  // Oslo). "Light" is tees and accessories, "heavy" hoodies and sweatpants.
  transitDays: { us: '4–6', caLight: '3–10', caHeavy: '8–13', euLight: '2–8', euHeavy: '7–20' },
}

export const CONTACT_EMAIL = 'hello@wakeinthedream.com'

// In the order the footer shows them. index.html tells search engines the same
// list (sameAs); commerce.test.ts checks that the two agree.
export const socialLinks = [
  { label: 'Instagram', href: 'https://www.instagram.com/wakeinthedream/' },
  { label: 'Threads', href: 'https://www.threads.net/@wakeinthedream' },
  { label: 'TikTok', href: 'https://www.tiktok.com/@wake.in.the.dream' },
  { label: 'Snapchat', href: 'https://www.snapchat.com/add/wakeinthedream' },
  { label: 'X', href: 'https://x.com/WakeInTheDream' },
  { label: 'YouTube', href: 'https://www.youtube.com/channel/UCZBcpjr5Cs3xxTqEB1xvYtA' },
  { label: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61595196042873' },
  { label: 'Pinterest', href: 'https://ca.pinterest.com/WakeInTheDream/' },
]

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
