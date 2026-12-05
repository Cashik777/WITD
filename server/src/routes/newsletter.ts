import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { subscribeToNewsletter, isNewsletterConfigured } from '../lib/email.js'
import { rateLimitKey } from '../lib/rateLimit.js'

export const newsletterRouter = Router()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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

newsletterRouter.post('/newsletter', newsletterLimiter, async (req, res) => {
  if (!isNewsletterConfigured) {
    return res.status(503).json({ error: 'Newsletter signup is not available yet.' })
  }
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' })
  }

  try {
    await subscribeToNewsletter(email)
    res.status(201).json({ ok: true })
  } catch (err) {
    console.error('Newsletter signup failed:', err)
    res.status(502).json({ error: 'Could not subscribe right now. Please try again.' })
  }
})
