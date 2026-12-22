import { couponRepository } from '../data/couponsDb.js'
import { orderRepository } from '../data/db.js'
import type { CouponKind } from '../models/Coupon.js'

export interface ValidatedCoupon {
  code: string | null
  percentOff: number
}

// Shared by routes/checkout.ts for both coupon slots — the homepage
// trace-the-shape reward (kind 'game') and whichever marketing coupon the
// customer holds ('newsletter_welcome' or 'drop') are the only two that can
// ever combine on one order, enforced by checking each against its allowed
// kind(s) here rather than letting any coupon go in either slot (which would
// let two of the same kind stack).
export async function validateCoupon(
  rawCode: unknown,
  allowedKinds: CouponKind | CouponKind[],
  messages: { notFound: string; expired: string },
  email: string
): Promise<ValidatedCoupon> {
  const code = rawCode ? String(rawCode).trim().toUpperCase() : ''
  if (!code) return { code: null, percentOff: 0 }
  const kinds = Array.isArray(allowedKinds) ? allowedKinds : [allowedKinds]
  const coupon = await couponRepository.findByCode(code)
  if (!coupon || !kinds.includes(coupon.kind)) throw new Error(messages.notFound)
  if (coupon.used) throw new Error('That code has already been used.')
  if (new Date(coupon.expiresAt).getTime() < Date.now()) throw new Error(messages.expired)
  const priorOrders = await orderRepository.findByEmail(email)
  if (priorOrders.some((o) => o.paymentStatus === 'paid')) throw new Error('This code is only valid on your first order.')
  return { code: coupon.code, percentOff: coupon.percentOff }
}
