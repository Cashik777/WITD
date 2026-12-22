// 'game' — the homepage trace-the-shape reward (20%, 1hr expiry).
// 'newsletter_welcome' — issued automatically right on a first-time
// newsletter signup, just for subscribing (10%, 30 days) — deliberately a
// smaller, immediate "thanks" rather than framed around any specific drop.
// 'drop' — a bigger incentive (15%) reserved for when there's an actual new
// collection to announce; never auto-sent on signup, only minted/emailed out
// manually later, whenever that's decided. Checkout treats 'game' and
// whichever of 'newsletter_welcome'/'drop' the customer holds as two
// separate slots (see routes/checkout.ts) — exactly one marketing coupon
// plus the game coupon can combine on an order, never two of the same kind
// (which is what actually prevents someone from signing up twice, or
// combining a welcome code with a drop code, to double a discount).
export type CouponKind = 'game' | 'newsletter_welcome' | 'drop'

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
