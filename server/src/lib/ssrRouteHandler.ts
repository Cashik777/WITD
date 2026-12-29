import { existsSync } from 'fs'
import path from 'path'
import type { Request, Response } from 'express'
import { productRepository } from '../data/productsDb.js'
import type { Product } from '../models/Product.js'
import {
  breadcrumbJsonLd,
  renderGenericPageMeta,
  renderProductMeta,
  websiteJsonLd,
  SITE_URL,
  type Locale,
} from './ssrHtml.js'
import { STATIC_PAGE_SEO, categorySlug, localizedUrl, seoStrings } from './seo.js'
import { wrapAsync } from './asyncRouter.js'
import { loadMerchandising } from '../routes/merchandising.js'
import type { Merchandising } from './merchandising.js'

// The homepage's largest picture, announced in the HTML so the browser starts
// on it before any script has run. Widths and `imagesizes` must match
// src/data/hero.ts. A hero garment without a cut-out gets no hint.
const HERO_WIDTHS = [520, 820, 1240]
const HERO_SIZES = '(min-width: 768px) min(46vw, 640px), min(86vw, 35svh)'
async function heroPreload(distPath: string): Promise<string | undefined> {
  const { heroSlug } = await loadMerchandising()
  const file = (w: number) => `/assets/hero/${heroSlug}-front-${w}.webp`
  if (!existsSync(path.join(distPath, file(HERO_WIDTHS[0])))) return undefined
  const srcset = HERO_WIDTHS.map((w) => `${file(w)} ${w}w`).join(', ')
  return `<link rel="preload" as="image" fetchpriority="high" href="${file(820)}" imagesrcset="${srcset}" imagesizes="${HERO_SIZES}" />`
}

// The same head start for the product page's first photo and the shop's first
// card. File sizes and `imagesizes` must match PHOTO_SIZES in
// src/components/ProductGallery.tsx and SIZES_ATTR in ProductCard.tsx: if they
// drift apart the page still works, it just downloads one photo twice.
const GALLERY_PHOTO = { files: ['400x500', '600x750', '1400x1750'], sizes: '(min-width: 768px) 560px, 100vw' }
const CARD_PHOTO = {
  files: ['400x500', '600x750'],
  sizes: '(min-width: 1440px) 330px, (min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw',
}
function photoPreload(product: Product | undefined, { backFirst }: Merchandising, { files, sizes }: typeof CARD_PHOTO, color?: string) {
  if (!product) return undefined
  const shown = color && product.colors.includes(color) ? color : product.colors[0]
  const photos = (shown && product.imagesByColor[shown]) || product.images
  const lead = backFirst.includes(product.slug) ? (photos[1] ?? photos[0]) : photos[0]
  if (!lead || /["<>\s]/.test(lead)) return undefined
  const srcset = files.map((size) => `${lead}-${size}.jpg ${parseInt(size)}w`).join(', ')
  return `<link rel="preload" as="image" fetchpriority="high" href="${lead}-${files[files.length - 1]}.jpg" imagesrcset="${srcset}" imagesizes="${sizes}" />`
}
// Only the unfiltered first page opens on a card that is known in advance.
async function shopPreload(req: Request, category?: string): Promise<string | undefined> {
  if (Object.keys(req.query).length > 0) return undefined
  try {
    const merchandising = await loadMerchandising()
    const products = (await productRepository.findAll()).filter((p) => p.visibility !== 'unlisted')
    const first = merchandising.catalogOrder
      .map((slug) => products.find((p) => p.slug === slug))
      .find((p) => p && (!category || p.category === category))
    return photoPreload(first, merchandising, CARD_PHOTO)
  } catch (err) {
    // A hint is never worth an error page.
    console.error('Could not pick a photo to preload', err)
    return undefined
  }
}

const LOCALE_PREFIXES: readonly Locale[] = ['fr', 'de', 'es']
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

    const seo = seoStrings(distPath, locale)
    const home = { name: 'WITD', url: localizedUrl('/', locale) }

    // A shared quiz result shows the friend's idea and garment, not the quiz in
    // general. Only known words from the address make it into the page.
    const theme = segments[0] === 'discover' && segments.length === 1 ? String(req.query.result ?? '') : ''
    if (seo?.quiz && theme && Object.hasOwn(seo.themes, theme)) {
      const wear = String(req.query.wear ?? '')
      const as = Object.hasOwn(seo.quiz.wear, wear) ? seo.quiz.wear[wear] : undefined
      const slug = String(req.query.piece ?? '')
      const piece = slug ? await productRepository.findBySlug(slug) : undefined
      const shown = piece && piece.visibility !== 'unlisted' ? piece.slug : undefined
      const query = new URLSearchParams({ result: theme, ...(as && { wear }), ...(shown && { piece: shown }) })
      const { name, body } = seo.themes[theme]
      return res.send(
        renderGenericPageMeta(distPath, canonicalUrl, {
          title: seo.quiz.shareText.replace('{{name}}', () => (as ? `${name}, ${as}` : name)),
          description: body,
          locale,
          barePath: rest,
          share: {
            url: `${canonicalUrl}?${query}`,
            image: shown && `${SITE_URL}/api/share/${encodeURIComponent(shown)}/card.jpg`,
          },
        }),
      )
    }

    // Home, and every fixed single-segment page (shop, about, cart, ...).
    if (segments.length <= 1) {
      const page = STATIC_PAGE_SEO[segments[0] ?? '']
      if (page) {
        return res.send(
          renderGenericPageMeta(distPath, canonicalUrl, {
            title: seo?.meta[page.titleKey],
            description: page.descriptionKey ? seo?.meta[page.descriptionKey] : undefined,
            locale,
            noindex: page.noindex,
            barePath: rest,
            jsonLd: segments.length === 0 ? [websiteJsonLd()] : undefined,
            headHtml:
              segments.length === 0
                ? await heroPreload(distPath)
                : segments[0] === 'shop'
                  ? await shopPreload(req)
                  : undefined,
          }),
        )
      }
    }

    // /shop/<category>. A category nobody has heard of renders an empty
    // listing rather than an error, so it is kept out of search results.
    if (segments.length === 2 && segments[0] === 'shop') {
      const known = Object.entries(seo?.categories ?? {}).find(([name]) => categorySlug(name) === segments[1])
      return res.send(
        renderGenericPageMeta(distPath, canonicalUrl, {
          title: known ? `${known[1]} — WITD` : seo?.meta.shopTitle,
          description: seo?.meta.shopDescription,
          locale,
          noindex: Boolean(seo) && !known,
          barePath: rest,
          headHtml: known && (await shopPreload(req, known[0])),
          jsonLd: known
            ? [
                breadcrumbJsonLd([
                  home,
                  { name: seo!.meta.shopTitle.split(' — ')[0], url: localizedUrl('/shop', locale) },
                  { name: known[1], url: canonicalUrl },
                ]),
              ]
            : undefined,
        }),
      )
    }

    // /meaning/<theme>: a fixed set, so anything else is a real 404.
    if (segments.length === 2 && segments[0] === 'meaning') {
      const theme = seo?.themes[segments[1]]
      if (theme) {
        return res.send(
          renderGenericPageMeta(distPath, canonicalUrl, {
            title: `${theme.name} — WITD`,
            description: theme.body,
            locale,
            barePath: rest,
            jsonLd: [
              breadcrumbJsonLd([
                home,
                { name: seo!.meta.meaningTitle.split(' — ')[0], url: localizedUrl('/meaning', locale) },
                { name: theme.name, url: canonicalUrl },
              ]),
            ],
          }),
        )
      }
    }

    // Early-access drop pages are reachable by any collection name (see
    // routes/products.ts) — an unknown one just renders an empty listing
    // client-side, not a 404. They are shared by link, never searched for.
    if (segments.length === 2 && segments[0] === 'drop') {
      return res.send(renderGenericPageMeta(distPath, canonicalUrl, { locale, noindex: true }))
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
      const categoryName = seo?.categories[product.category] ?? product.category
      return res.send(
        renderProductMeta(distPath, product, locale, canonicalUrl, {
          barePath: rest,
          headHtml: photoPreload(product, await loadMerchandising(), GALLERY_PHOTO, String(req.query.color ?? '')),
          jsonLd: [
            breadcrumbJsonLd([
              home,
              { name: categoryName, url: localizedUrl(`/shop/${categorySlug(product.category)}`, locale) },
              { name: product.translations?.[locale as 'fr']?.name || product.name, url: canonicalUrl },
            ]),
          ],
        }),
      )
    }

    // Anything else — unknown path, or a known prefix used with the wrong
    // shape (e.g. bare /product, or a third segment nothing defines) —
    // doesn't correspond to real content. Serve the SPA shell so the client
    // router can still render its own NotFound page, but with a genuine 404
    // status so crawlers don't index it as a real page.
    res.status(404).sendFile(path.join(distPath, 'index.html'))
  })
}
