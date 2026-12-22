// 'game' — the homepage trace-the-shape reward (20%, 1hr expiry).
// 'newsletter_welcome' — issued on a first-time newsletter signup (15%, 30
// days). Checkout treats these as two separate slots (see routes/checkout.ts)
// so exactly one of each kind can be redeemed together on the same order —
// never two of the same kind, which is what actually prevents someone from
// signing up twice to double a discount.
export type CouponKind = 'game' | 'newsletter_welcome'

export interface Coupon {
  id: string
  code: string
  percentOff: number
  kind: CouponKind
  used: boolean
  usedByEmail: string | null
  createdAt: string
  expiresAt: string
  usedAt: string | null
}
