import { asyncRouter } from '../lib/asyncRouter.js'
import rateLimit from 'express-rate-limit'
import { productRepository } from '../data/productsDb.js'
import { trafficRepository } from '../data/trafficDb.js'
import { resolveSource } from '../lib/traffic.js'
import { rateLimitKey } from '../lib/rateLimit.js'
import { SESSION_COOKIE } from '../lib/requireAdmin.js'

export const trackRouter = asyncRouter()

// Generous, not a checkout-grade limit: a single page visit can fire several
// of these in a row (visit + product_view + add_to_cart), and this must
// never be the thing that makes browsing feel slow. Still firm enough to
// stop a script from inflating a channel's numbers.
const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
})

const ALLOWED_TYPES = new Set(['visit', 'product_view', 'add_to_cart', 'checkout_started'])

// Best-effort only — a determined bot can fake a UA, but this filters out
// the common, honest ones (search/social-preview crawlers, uptime pings,
// bare HTTP clients) for free, with no false positives on a real browser.
const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|discordbot|telegrambot|slackbot|curl|wget|python-requests|axios|go-http-client|headlesschrome/i

trackRouter.post('/track', trackLimiter, async (req, res) => {
  // Always 200 — a tracking call must never surface as an error the
  // frontend has to handle, and never blocks or slows down the page it's
  // called from (see src/lib/track.ts on the client side: fire-and-forget).
  try {
    // Skip the site owner's own admin-logged-in browsing, and don't bother
    // doing anything at all for well-known bots.
    if (req.cookies?.[SESSION_COOKIE]) return res.status(200).json({ ok: true })
    const ua = req.headers['user-agent']
    if (!ua || BOT_UA.test(ua)) return res.status(200).json({ ok: true })

    const type = req.body?.type
    if (!ALLOWED_TYPES.has(type)) return res.status(400).json({ error: 'Unknown event type.' })

    let productId: string | undefined
    if (type === 'product_view' || type === 'add_to_cart') {
      const rawProductId = req.body?.productId
      if (typeof rawProductId !== 'string' || !rawProductId) {
        return res.status(400).json({ error: 'productId is required for this event type.' })
      }
      const product = await productRepository.findById(rawProductId)
      if (!product) return res.status(400).json({ error: 'Unknown product.' })
      productId = product.id
    }

    const code = typeof req.body?.code === 'string' ? req.body.code : undefined
    const referrer = typeof req.body?.referrer === 'string' ? req.body.referrer : undefined
    const source = resolveSource(req, res, { code, referrer })
    const internal = Boolean(req.body?.internal)

    const date = new Date().toISOString().slice(0, 10)
    await trafficRepository.recordEvent({ date, source, type, productId, internal })

    res.status(200).json({ ok: true })
  } catch (err) {
    console.error('track event failed', err)
    res.status(200).json({ ok: true })
  }
})
