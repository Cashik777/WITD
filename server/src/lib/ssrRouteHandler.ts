import { existsSync } from 'fs'
import path from 'path'
import type { Request, Response } from 'express'
import { productRepository } from '../data/productsDb.js'
import type { Product } from '../models/Product.js'
import {
  breadcrumbJsonLd,
  itemListJsonLd,
  localizedProductText,
  productImageUrl,
  renderGenericPageMeta,
  renderProductMeta,
  websiteJsonLd,
  SITE_URL,
  type Locale,
  type PageMeta,
  type PlainContent,
} from './ssrHtml.js'
import { STATIC_PAGE_SEO, categorySlug, localizedUrl, pieces, productTitle, seoStrings, themesOf, type SeoStrings } from './seo.js'
import { productFirstPaint, shopFirstPaint, type FirstPhoto } from './firstPaint.js'
import { photoFile } from './photoFile.js'
import { wrapAsync } from './asyncRouter.js'
import { averageRating, reviewRepository } from '../data/reviewsDb.js'
import { loadMerchandising } from '../routes/merchandising.js'
import { publicMerchandising, withFeaturedColor, type Merchandising } from './merchandising.js'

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
const GALLERY_PHOTO = { files: ['600x750', '900x1125', '1400x1750'], sizes: '(min-width: 768px) 450px, (min-resolution: 2.5dppx) 66vw, 100vw' }
const CARD_PHOTO = {
  files: ['400x500', '600x750'],
  sizes: '(min-width: 1440px) 330px, (min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw',
}
function firstPhoto(product: Product | undefined, { backFirst }: Merchandising, { files, sizes }: typeof CARD_PHOTO, color?: string): FirstPhoto | undefined {
  if (!product) return undefined
  const shown = color && product.colors.includes(color) ? color : product.colors[0]
  const photos = (shown && product.imagesByColor[shown]) || product.images
  const lead = backFirst.includes(product.slug) ? (photos[1] ?? photos[0]) : photos[0]
  if (!lead || /["<>\s]/.test(lead)) return undefined
  return { lead, sizes, srcset: files.map((size) => `${photoFile(lead, size)} ${parseInt(size)}w`).join(', ') }
}
// A phone starts with a smaller file (firstPaint.ts), and this one must not
// compete with it.
const FOR_WIDE_SCREENS = ' media="(min-width: 768px)"'
function photoPreload(photo: FirstPhoto | undefined, media: string): string | undefined {
  if (!photo) return undefined
  const { lead, srcset, sizes } = photo
  const largest = srcset.split(', ').pop()!.split(' ')[0]
  return lead && `<link rel="preload" as="image" fetchpriority="high" href="${largest}" imagesrcset="${srcset}" imagesizes="${sizes}"${media} />`
}
// Every page a search engine may show, for the link list below.
function siteLinks(seo: SeoStrings | null, locale: Locale): PlainContent['links'] {
  const nav = seo?.nav ?? {}
  return [
    { name: 'WITD', url: localizedUrl('/', locale) },
    ...(['shop', 'newDrop', 'meaning', 'about', 'help'] as const)
      .filter((key) => nav[key])
      .map((key) => ({ name: nav[key], url: localizedUrl(key === 'newDrop' ? '/new-drop' : `/${key}`, locale) })),
    ...Object.entries(seo?.categories ?? {}).map(([name, label]) => ({
      name: label,
      url: localizedUrl(`/shop/${categorySlug(name)}`, locale),
    })),
  ]
}

// What a listing page lists, for search engines and for reading without
// scripts. Order and choice follow the shop's own settings. Early-access
// pieces are never in it.
async function listing(
  locale: Locale,
  seo: SeoStrings | null,
  heading: string,
  text: string | undefined,
  choose: (products: Product[], m: Merchandising) => Product[]
): Promise<Pick<PageMeta, 'plain'> & { itemList: unknown[]; count: number }> {
  try {
    const m = await loadMerchandising()
    const place = new Map((m.catalogOrder ?? []).map((slug, i) => [slug, i]))
    const open = (await productRepository.findAll())
      .filter((p) => p.visibility !== 'unlisted')
      .sort((a, b) => (place.get(a.slug) ?? 999) - (place.get(b.slug) ?? 999))
    const items = choose(open, m).map((p) => ({
      name: localizedProductText(p, locale).name,
      url: localizedUrl(`/product/${encodeURIComponent(p.slug)}`, locale),
      note: `CA$${p.price}`,
    }))
    return {
      plain: { heading, text, links: [...items, ...siteLinks(seo, locale)] },
      itemList: items.length > 0 ? [itemListJsonLd(items)] : [],
      count: items.length,
    }
  } catch (err) {
    // The page itself works without it.
    console.error('Could not list products for a page', err)
    return { plain: { heading, text, links: siteLinks(seo, locale) }, itemList: [], count: 0 }
  }
}
// Further pages of a list (/shop?page=2) show other pieces, so each is a page
// of its own to a search engine. Filters and sorting only rearrange the list
// and stay under its plain address. 28 is PAGE_SIZE in src/components/Catalog.tsx.
function pageQuery(req: Request, count: number): string {
  const page = Number(req.query.page)
  const real = Object.keys(req.query).length === 1 && Number.isInteger(page) && page > 1 && page <= Math.ceil(count / 28)
  return real ? `?page=${page}` : ''
}
// The brand's own story, which the owner edits in the admin panel.
async function origin(locale: Locale): Promise<{ text: string }[]> {
  try {
    const { origin: story } = await loadMerchandising()
    const text = story[locale] || story.en
    return text ? [{ text }] : []
  } catch (err) {
    console.error('Could not read the story for a page', err)
    return []
  }
}
const newest = (products: Product[]) => [...products].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12)
const bySlugs = (products: Product[], slugs: string[]) =>
  slugs.map((slug) => products.find((p) => p.slug === slug)).filter((p): p is Product => Boolean(p))

// The two things a page gets from its first photo.
function opening(photo: FirstPhoto | undefined, paint: (photo: FirstPhoto) => string | undefined): Pick<PageMeta, 'headHtml' | 'firstPaint'> {
  return { headHtml: photoPreload(photo, FOR_WIDE_SCREENS), firstPaint: photo && paint(photo) }
}

// Only the unfiltered first page opens on a card that is known in advance.
async function shopPhoto(req: Request, category?: string): Promise<FirstPhoto | undefined> {
  if (Object.keys(req.query).length > 0) return undefined
  try {
    const merchandising = await loadMerchandising()
    const products = (await productRepository.findAll()).filter((p) => p.visibility !== 'unlisted')
    const first = merchandising.catalogOrder
      .map((slug) => products.find((p) => p.slug === slug))
      .find((p) => p && (!category || p.category === category))
    return firstPhoto(first && withFeaturedColor(first, merchandising), merchandising, CARD_PHOTO)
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
        const segment = segments[0] ?? ''
        const title = seo?.meta[page.titleKey]
        const description = page.descriptionKey ? seo?.meta[page.descriptionKey] : undefined
        const nav = seo?.nav ?? {}
        const list =
          segment === 'shop'
            ? await listing(locale, seo, nav.shop ?? 'WITD', description, (all) => all)
            : segment === 'new-drop'
              ? await listing(locale, seo, nav.newDrop ?? 'WITD', description, (all, m) => {
                  const drop = publicMerchandising(m).drops?.[0]
                  return drop ? bySlugs(all, drop.products) : newest(all)
                })
              : null
        const nth = segment === 'shop' ? pageQuery(req, list?.count ?? 0) : ''
        return res.send(
          renderGenericPageMeta(distPath, canonicalUrl + nth, {
            title,
            description,
            locale,
            noindex: page.noindex,
            barePath: rest + nth,
            jsonLd: segments.length === 0 ? [websiteJsonLd()] : list?.itemList,
            plain:
              list?.plain ??
              (page.noindex
                ? undefined
                : {
                    heading: title ?? 'WITD',
                    text: description,
                    sections: [...(segment === 'about' ? await origin(locale) : []), ...(seo?.pages?.[segment] ?? [])],
                    links: [
                      ...siteLinks(seo, locale),
                      ...(segment === 'meaning'
                        ? Object.entries(seo?.themes ?? {}).map(([id, th]) => ({
                            name: th.name,
                            url: localizedUrl(`/meaning/${id}`, locale),
                            note: th.body,
                          }))
                        : []),
                    ],
                  }),
            ...(segments.length === 0 && { headHtml: await heroPreload(distPath) }),
            ...(segment === 'shop' &&
              opening(await shopPhoto(req), (photo) => seo?.shop && shopFirstPaint(photo, distPath, seo.shop.title, seo.shop.subtitle))),
          }),
        )
      }
    }

    // /shop/<category>. A category nobody has heard of renders an empty
    // listing rather than an error, so it is kept out of search results.
    if (segments.length === 2 && segments[0] === 'shop') {
      const known = Object.entries(seo?.categories ?? {}).find(([name]) => categorySlug(name) === segments[1])
      const description = seo?.meta.categoryDescription?.[segments[1]] ?? seo?.meta.shopDescription
      const list = known && (await listing(locale, seo, known[1], description, (all) => all.filter((p) => p.category === known[0])))
      const nth = pageQuery(req, (list && list.count) || 0)
      return res.send(
        renderGenericPageMeta(distPath, canonicalUrl + nth, {
          title: known ? (seo?.meta.categoryTitle?.[segments[1]] ?? `${known[1]} | WITD`) : seo?.meta.shopTitle,
          description,
          plain: list?.plain,
          locale,
          noindex: Boolean(seo) && !known,
          barePath: rest + nth,
          ...(known &&
            opening(await shopPhoto(req, known[0]), (photo) => seo?.shop && shopFirstPaint(photo, distPath, known[1], seo.shop.subtitle))),
          jsonLd: list
            ? [
                ...list.itemList,
                breadcrumbJsonLd([
                  home,
                  { name: seo?.nav?.shop ?? 'Shop', url: localizedUrl('/shop', locale) },
                  { name: known![1], url: canonicalUrl },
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
        const known = pieces(distPath)
        const list = await listing(locale, seo, theme.name, theme.body, (all) =>
          all.filter((p) => themesOf(p, known).includes(segments[1]))
        )
        return res.send(
          renderGenericPageMeta(distPath, canonicalUrl, {
            title: seo?.meta.themeTitle?.replace('{{name}}', () => theme.name) ?? `${theme.name} | WITD`,
            description: theme.body,
            locale,
            barePath: rest,
            plain: list.plain,
            jsonLd: [
              ...list.itemList,
              breadcrumbJsonLd([
                home,
                { name: seo?.nav?.meaning ?? 'Meaning', url: localizedUrl('/meaning', locale) },
                { name: theme.name, url: canonicalUrl },
              ]),
            ],
          }),
        )
      }
    }

    // A published release. Drafts and unknown names are a real 404.
    if (segments.length === 2 && segments[0] === 'new-drop') {
      const drop = publicMerchandising(await loadMerchandising()).drops?.find((d) => d.slug === segments[1])
      if (drop) {
        // Its first paragraph says it all in one line; a search result has no room for more.
        const text = (drop.manifesto[locale] || drop.manifesto.en)?.split(/\n{2,}/)[0] || seo?.meta.newDropDescription
        const list = await listing(locale, seo, drop.title, text, (all) => bySlugs(all, drop.products))
        return res.send(
          renderGenericPageMeta(distPath, canonicalUrl, {
            title: `${drop.title} | WITD`,
            description: text,
            locale,
            barePath: rest,
            plain: list.plain,
            jsonLd: [
              ...list.itemList,
              breadcrumbJsonLd([
                home,
                { name: seo?.nav?.newDrop ?? 'New Drop', url: localizedUrl('/new-drop', locale) },
                { name: drop.title, url: canonicalUrl },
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
      const found = await productRepository.findBySlug(slug)
      if (!found) {
        return res.status(404).sendFile(path.join(distPath, 'index.html'))
      }
      const merchandising = await loadMerchandising()
      const product = withFeaturedColor(found, merchandising)
      const categoryName = seo?.categories[product.category] ?? product.category
      const local = localizedProductText(product, locale)
      const lead = product.imagesByColor[product.colors[0]]?.[0] ?? product.images[0]
      const photo = firstPhoto(product, merchandising, GALLERY_PHOTO, String(req.query.color ?? ''))
      // The page must open even when the reviews can't be read.
      const reviews = await reviewRepository.approved(product.id).catch(() => [])
      return res.send(
        renderProductMeta(distPath, product, locale, canonicalUrl, {
          title: productTitle(product, local.name, pieces(distPath)[product.slug]?.gsm, seo?.meta.product),
          noindex: product.visibility === 'unlisted',
          plain: {
            heading: local.name,
            lines: [`CA$${product.price}`, categoryName, product.colors.join(', '), product.sizes.join(', ')].filter(Boolean),
            text: local.description,
            image: lead ? { url: productImageUrl(lead), alt: local.name } : undefined,
            sections: [
              ...(local.idea ? [{ text: local.idea }] : []),
              ...(seo?.specs?.[product.slug] ?? []).map((text) => ({ text })),
              ...(seo?.care && product.careInstructions && locale === 'en' ? [{ text: `${seo.care}: ${product.careInstructions}` }] : []),
            ],
            links: [
              ...themesOf(product, pieces(distPath)).flatMap((id) =>
                seo?.themes[id] ? [{ name: seo.themes[id].name, url: localizedUrl(`/meaning/${id}`, locale) }] : []
              ),
              ...siteLinks(seo, locale),
            ],
          },
          barePath: rest,
          rating: reviews.length > 0 ? { average: averageRating(reviews), count: reviews.length } : undefined,
          headHtml: photoPreload(photo, FOR_WIDE_SCREENS),
          firstPaint: photo && productFirstPaint(photo, distPath),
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
