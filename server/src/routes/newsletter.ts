import { asyncRouter } from '../lib/asyncRouter.js'
import { randomUUID } from 'crypto'
import rateLimit from 'express-rate-limit'
import { subscribeToNewsletter, isNewsletterConfigured, isNewNewsletterContact, sendNewsletterWelcomeEmail } from '../lib/email.js'
import { couponRepository } from '../data/couponsDb.js'
import { generateCouponCode } from '../lib/couponCode.js'
import { rateLimitKey } from '../lib/rateLimit.js'

export const newsletterRouter = asyncRouter()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const WELCOME_PERCENT_OFF = 10
const WELCOME_VALID_FOR_MS = 30 * 24 * 60 * 60 * 1000

// Unauthenticated, each call is a real API call to Resend — nothing stops
// a script from hammering this otherwise.
const newsletterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { error: 'Too many attempts. Please try again later.' },
})

function resolveLocale(raw: unknown): 'en' | 'fr' | 'de' | 'es' {
  if (raw === 'fr' || raw === 'de' || raw === 'es') return raw
  return 'en'
}

newsletterRouter.post('/newsletter', newsletterLimiter, async (req, res) => {
  if (!isNewsletterConfigured) {
    return res.status(503).json({ error: 'Newsletter signup is not available yet.' })
  }
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' })
  }

  try {
    // Checked before subscribing — Resend's contacts endpoint upserts by
    // email, so this is the only way to tell "first time" from "resubmitted
    // the same form twice" (the latter must never mint a second coupon).
    const isNew = await isNewNewsletterContact(email)
    await subscribeToNewsletter(email)

    if (isNew) {
      const now = new Date()
      const coupon = {
        id: randomUUID(),
        code: generateCouponCode(),
        percentOff: WELCOME_PERCENT_OFF,
        kind: 'newsletter_welcome' as const,
        used: false,
        usedByEmail: null,
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + WELCOME_VALID_FOR_MS).toISOString(),
        usedAt: null,
      }
      await couponRepository.create(coupon)
      try {
        await sendNewsletterWelcomeEmail(email, coupon.code, coupon.expiresAt, resolveLocale(req.body?.locale))
      } catch (emailErr) {
        // The subscription itself already succeeded — a failed welcome
        // email shouldn't turn into a signup error for the visitor.
        console.error('Newsletter welcome email failed:', emailErr)
      }
    }

    res.status(201).json({ ok: true })
  } catch (err) {
    console.error('Newsletter signup failed:', err)
    res.status(502).json({ error: 'Could not subscribe right now. Please try again.' })
  }
})
