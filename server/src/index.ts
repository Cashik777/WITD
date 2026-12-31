import 'dotenv/config'
import path from 'path'
import { fileURLToPath } from 'url'
import { existsSync } from 'fs'
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { checkoutRouter } from './routes/checkout.js'
import { webhookRouter } from './routes/webhooks.js'
import { ordersRouter } from './routes/orders.js'
import { couponsRouter } from './routes/coupons.js'
import { geoRouter } from './routes/geo.js'
import { discordAuthRouter } from './routes/discordAuth.js'
import { discordInteractionsRouter } from './routes/discordInteractions.js'
import { productsRouter } from './routes/products.js'
import { categoriesRouter } from './routes/categories.js'
import { merchandisingRouter } from './routes/merchandising.js'
import { outlineRouter } from './routes/outline.js'
import { createPhotoRouter } from './routes/photo.js'
import { reviewsRouter } from './routes/reviews.js'
import { createShareRouter } from './routes/share.js'
import { adminAuthRouter } from './routes/adminAuth.js'
import { adminRouter } from './routes/admin.js'
import { accountRouter } from './routes/account.js'
import { newsletterRouter } from './routes/newsletter.js'
import { sitemapRouter } from './routes/sitemap.js'
import { trackRouter } from './routes/track.js'
import { isStripeConfigured } from './lib/stripe.js'
import { isAuthConfigured } from './lib/auth.js'
import { createSsrCatchAllHandler } from './lib/ssrRouteHandler.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT ? Number(process.env.PORT) : 4242
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173'

// Required for req.ip / express-rate-limit to see the real client IP
// instead of Render's own proxy address for every request — the live site
// is reached as Client -> Cloudflare -> Render -> here, two hops of proxy
// in front of this app. Without this, every rate limiter below shares one
// bucket across all visitors globally instead of limiting per-IP (see
// lib/rateLimit.ts for the Cloudflare-specific header those limiters
// prefer over req.ip anyway).
app.set('trust proxy', 1)

// contentSecurityPolicy and crossOriginEmbedderPolicy are off: the frontend
// relies on React inline style props (blocked by a default style-src) and
// loads product photos cross-origin (blocked by default COEP) — a
// default-strict CSP would break real pages, not just tighten headers.
// Everything else here (HSTS, nosniff, frameguard, hidePoweredBy, referrer
// policy) is safe with zero risk of breakage.
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }))
app.use(cors({ origin: FRONTEND_URL, credentials: true }))
app.use(cookieParser())

// IMPORTANT: the Stripe webhook route needs the raw, unparsed request body
// to verify the signature — it must be mounted with express.raw() BEFORE
// the global express.json() below, and matched by exact path so json()
// never touches it.
app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRouter)

// Same reasoning as the Stripe webhook above — Discord's Ed25519 signature
// check needs the exact raw body. Mounted on the EXACT path, not a shared
// '/api' prefix — a shared prefix would run express.raw() in front of every
// other /api/* route too, consuming the body stream before express.json()
// below ever saw it, silently turning every other route's req.body empty.
app.use('/api/discord/interactions', express.raw({ type: 'application/json' }), discordInteractionsRouter)

app.use(express.json())
app.use('/api', checkoutRouter)
app.use('/api', ordersRouter)
app.use('/api', couponsRouter)
app.use('/api', geoRouter)
app.use('/api', discordAuthRouter)
app.use('/api', productsRouter)
app.use('/api', categoriesRouter)
app.use('/api', merchandisingRouter)
app.use('/api', outlineRouter)
app.use('/api', createPhotoRouter(path.resolve(__dirname, '../../dist')))
app.use('/api', reviewsRouter)
app.use('/api', createShareRouter(path.resolve(__dirname, '../../dist')))
app.use('/api/admin', adminAuthRouter)
app.use('/api/admin', adminRouter)
app.use('/api', accountRouter)
app.use('/api', newsletterRouter)
app.use('/api', trackRouter)

// Public and unauthenticated (Render's own health check, and an external
// uptime ping hit this to keep the free-tier instance from spinning down) —
// deliberately bare so it never reveals which third-party services this
// storefront runs on. The detailed breakdown lives at /api/admin/health
// instead, behind the same session auth as the rest of the admin panel.
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

// Mounted at the root (not /api) since /sitemap.xml is where crawlers and
// robots.txt's Sitemap: directive expect to find it — must come before the
// SPA catch-all below, which otherwise matches any non-/api path and would
// serve index.html instead of the XML.
app.use(sitemapRouter)

// Serve the built frontend (repo root `npm run build`) so one process on one
// port can host the whole site behind a reverse proxy — only used when the
// built assets exist; in local dev the Vite dev server (port 5173) handles
// the frontend instead and this block is a no-op.
const distPath = path.resolve(__dirname, '../../dist')
if (existsSync(distPath)) {
  // index: false matters here — express.static's default behavior serves
  // index.html directly (bypassing everything below) for any directory-like
  // request, which silently swallowed "/", "/fr", "/de", and "/es" before
  // this was added, since those never reached the SSR-meta/404 handler at
  // all. Every actual asset (hashed JS/CSS, /products/**, favicons) still
  // has a real file path and is served normally either way.
  app.use(
    express.static(distPath, {
      index: false,
      setHeaders: (res, filePath) => {
        const rel = path.relative(distPath, filePath).split(path.sep).join('/')
        // Vite puts a content hash in every filename under /assets/*.js|css,
        // so a changed file is a new URL and the old one can be kept forever.
        if (/^assets\/[^/]+-[\w-]{8,}\.(js|css|woff2)$/.test(rel)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        } else if (/\.(jpe?g|png|webp|avif|svg|ico|woff2|mp4|webm)$/.test(rel)) {
          // Photos keep their name when they are re-shot: a day in the
          // browser, then a background check for a newer one.
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
        }
      },
    })
  )
  app.get(/^(?!\/api).*/, createSsrCatchAllHandler(distPath))
}

// Final safety net — catches whatever a wrapped async handler (see
// lib/asyncRouter.ts) passes to next(err): a thrown error, a rejected
// promise, a database outage, anything. Without this, Express's own
// default error handler would still respond safely (it never crashes the
// process on its own), but this keeps the response generic and the log
// line consistent instead of depending on Express's default formatting.
// Must be registered last — Express only treats a 4-arg function as error
// middleware, and only reaches it via next(err).
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled request error', err)
  if (res.headersSent) return
  res.status(500).json({ error: 'Internal server error.' })
})

app.listen(PORT, () => {
  console.log(`WITD server listening on http://localhost:${PORT}`)
  if (!isStripeConfigured) {
    console.warn('STRIPE_SECRET_KEY is not set — checkout will return 503 until it is added to server/.env')
  }
  if (!isAuthConfigured) {
    console.warn('SESSION_SECRET is not set — admin login will return 503 until it is added to server/.env')
  }
})
