import path from 'path'
import { fileURLToPath } from 'url'
import { asyncRouter } from '../lib/asyncRouter.js'
import { productRepository } from '../data/productsDb.js'
import { SEO_LOCALES, STATIC_PAGE_SEO, categorySlug, localizedUrl, seoStrings } from '../lib/seo.js'
import { productImageUrl } from '../lib/ssrHtml.js'
import { leadPhoto } from '../lib/sharePicture.js'
import { publicMerchandising, withFeaturedColor } from '../lib/merchandising.js'
import type { Product } from '../models/Product.js'
import { loadMerchandising } from './merchandising.js'

export const sitemapRouter = asyncRouter()

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../dist')

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// One entry per page and language, each listing all its translations, which
// is how search engines learn that /fr/shop is the French /shop and not a
// duplicate of it.
function entries(barePath: string, extra: { lastmod?: string; image?: string } = {}): string[] {
  const alternates = [
    ...SEO_LOCALES.map((l) => ({ lang: l as string, url: localizedUrl(barePath, l) })),
    { lang: 'x-default', url: localizedUrl(barePath, 'en') },
  ]
    .map((a) => `    <xhtml:link rel="alternate" hreflang="${a.lang}" href="${escapeXml(a.url)}"/>`)
    .join('\n')
  return SEO_LOCALES.map((l) =>
    [
      '  <url>',
      `    <loc>${escapeXml(localizedUrl(barePath, l))}</loc>`,
      ...(extra.lastmod ? [`    <lastmod>${extra.lastmod}</lastmod>`] : []),
      alternates,
      ...(extra.image ? [`    <image:image><image:loc>${escapeXml(extra.image)}</image:loc></image:image>`] : []),
      '  </url>',
    ].join('\n')
  )
}

// Generated on every request rather than written to a static file — the
// product catalog changes through the admin panel, and a stale sitemap
// (missing new products, still listing removed ones) is worse than no
// sitemap at all for how crawlers trust it going forward.
sitemapRouter.get('/sitemap.xml', async (_req, res) => {
  // Early-access pieces are only for people who were sent the link: they
  // must never be announced here.
  const products = (await productRepository.findAll()).filter((p) => p.visibility !== 'unlisted')
  const merchandising = await loadMerchandising()
  const photo = (p: Product) => {
    const base = leadPhoto(withFeaturedColor(p, merchandising), merchandising)
    return base && productImageUrl(base)
  }
  const pages = Object.entries(STATIC_PAGE_SEO)
    .filter(([, page]) => !page.noindex)
    .map(([segment]) => `/${segment}`)
  const categories = [...new Set(products.map((p) => `/shop/${categorySlug(p.category)}`))]
  const themes = Object.keys(seoStrings(DIST, 'en')?.themes ?? {}).map((id) => `/meaning/${id}`)

  const drops = publicMerchandising(merchandising).drops?.map((d) => `/new-drop/${d.slug}`) ?? []

  // Pages that list pieces changed when the newest change to a piece was made.
  const latest = products.map((p) => p.updatedAt?.slice(0, 10) ?? '').sort().at(-1) || undefined
  const lists = new Set(['/', '/shop', '/new-drop', ...categories, ...themes])

  const body = [
    ...[...pages, ...categories, ...themes, ...drops].flatMap((p) => entries(p, lists.has(p) ? { lastmod: latest } : {})),
    ...products.flatMap((p) =>
      entries(`/product/${p.slug}`, {
        lastmod: p.updatedAt?.slice(0, 10),
        image: photo(p),
      })
    ),
  ]
  res
    .set('Content-Type', 'application/xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body.join('\n')}\n</urlset>`
    )
})
