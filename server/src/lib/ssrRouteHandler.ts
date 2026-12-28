import path from 'path'
import type { Request, Response } from 'express'
import { productRepository } from '../data/productsDb.js'
import { renderGenericPageMeta, renderProductMeta, SITE_URL, type Locale } from './ssrHtml.js'
import { wrapAsync } from './asyncRouter.js'

const LOCALE_PREFIXES: readonly Locale[] = ['fr', 'de', 'es']
// Mirrors src/App.tsx's StorefrontRoutes exactly (kept in sync by hand —
// the two projects don't share code) — every one of these is a single
// fixed path segment with no params. 'product' and 'drop' are handled
// separately below since they take a param.
const STATIC_PAGES = new Set([
  'shop',
  'about',
  'community',
  'cart',
  'checkout',
  'order-confirmation',
  'verify',
  'search',
  'account',
  'privacy',
  'terms',
  '404',
])

// Extracted into its own module (rather than left inline in index.ts) so it
// can be exercised directly in tests without booting the whole app/server.
export function createSsrCatchAllHandler(distPath: string) {
  return wrapAsync(async (req: Request, res: Response) => {
    // Admin is its own SPA section, never locale-prefixed, and not a public
    // SEO/crawler surface — always serve the shell unchanged.
    if (req.path.startsWith('/admin')) {
      return res.sendFile(path.join(distPath, 'index.html'))
    }

    let locale: Locale = 'en'
    let rest = req.path
    for (const loc of LOCALE_PREFIXES) {
      if (req.path === `/${loc}` || req.path.startsWith(`/${loc}/`)) {
        locale = loc
        rest = req.path.slice(loc.length + 1) || '/'
        break
      }
    }
    const localePrefix = locale === 'en' ? '' : `/${locale}`
    const canonicalPath = rest === '/' ? '' : rest
    const canonicalUrl = `${SITE_URL}${localePrefix}${canonicalPath}`
    const segments = rest.split('/').filter(Boolean)

    // Home, and every fixed single-segment page (shop, about, cart, ...).
    // 'shop' alone or 'shop/:category' both resolve here — an unknown
    // category is a valid (if empty) listing, not a 404, same as a drop
    // page below.
    if (
      segments.length === 0 ||
      (segments.length === 1 && STATIC_PAGES.has(segments[0])) ||
      (segments.length === 2 && segments[0] === 'shop')
    ) {
      return res.send(renderGenericPageMeta(distPath, canonicalUrl))
    }

    // Early-access drop pages are reachable by any collection name (see
    // routes/products.ts) — an unknown one just renders an empty listing
    // client-side, not a 404.
    if (segments.length === 2 && segments[0] === 'drop') {
      return res.send(renderGenericPageMeta(distPath, canonicalUrl))
    }

    if (segments.length === 2 && segments[0] === 'product') {
      // A malformed percent-encoded segment (e.g. an incomplete "%A" escape)
      // makes decodeURIComponent throw a URIError — that's a genuinely bad
      // request, not a missing product, so it gets its own 400 rather than
      // falling through to the general error-handling middleware's 500.
      let slug: string
      try {
        slug = decodeURIComponent(segments[1])
      } catch {
        return res.status(400).sendFile(path.join(distPath, 'index.html'))
      }
      const product = await productRepository.findBySlug(slug)
      if (!product) {
        return res.status(404).sendFile(path.join(distPath, 'index.html'))
      }
      return res.send(renderProductMeta(distPath, product, locale, canonicalUrl))
    }

    // Anything else — unknown path, or a known prefix used with the wrong
    // shape (e.g. bare /product, or a third segment nothing defines) —
    // doesn't correspond to real content. Serve the SPA shell so the client
    // router can still render its own NotFound page, but with a genuine 404
    // status so crawlers don't index it as a real page.
    res.status(404).sendFile(path.join(distPath, 'index.html'))
  })
}
