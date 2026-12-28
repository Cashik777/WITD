import { asyncRouter } from '../lib/asyncRouter.js'
import { randomUUID } from 'crypto'
import rateLimit from 'express-rate-limit'
import { couponRepository } from '../data/couponsDb.js'
import { generateCouponCode } from '../lib/couponCode.js'
import { rateLimitKey } from '../lib/rateLimit.js'
import type { Coupon } from '../models/Coupon.js'

export const couponsRouter = asyncRouter()

const VALID_FOR_MS = 60 * 60 * 1000 // 1 hour — keeps it feeling like a live reward, not a code to stockpile

// There's no server-side proof the 20-shape game was actually played (see
// below) — without this, the endpoint is just "mint an unlimited number of
// working 20%-off codes," one unauthenticated POST at a time. Generous
// enough for a household sharing one IP to play repeatedly, not for a
// script.
const claimLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { error: 'Too many codes claimed from here recently. Please try again later.' },
})

// Rewards the homepage trace-the-shape toy — complete 20 shapes and the
// client claims a one-time 20%-off code here. There's no server-side proof
// the 20 shapes were actually traced (that state lives entirely in the
// browser); this is a lightweight marketing gimmick, not a guarded reward,
// so the real protections are the things that matter for revenue: the code
// is single-use (enforced atomically at the DB level in markUsed), expires
// an hour after being issued, and checkout only honors it on a customer's
// first paid order.
couponsRouter.post('/coupons/claim', claimLimiter, async (_req, res) => {
  try {
    const now = new Date()
    const coupon: Coupon = {
      id: randomUUID(),
      code: generateCouponCode(),
      percentOff: 20,
      kind: 'game',
      used: false,
      usedByEmail: null,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + VALID_FOR_MS).toISOString(),
      usedAt: null,
    }
    await couponRepository.create(coupon)
    res.status(201).json({ code: coupon.code, percentOff: coupon.percentOff, expiresAt: coupon.expiresAt })
  } catch (err) {
    console.error('coupon claim failed', err)
    res.status(500).json({ error: 'Could not generate a code right now. Please try again.' })
  }
})
