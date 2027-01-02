import { readFileSync } from 'fs'
import path from 'path'
import type { Product } from '../models/Product.js'
import { RETURN_DAYS, SHIPS_TO, shippingFor } from './shipping.js'
import { SEO_LOCALES, SITE_URL, localizedUrl, type Locale } from './seo.js'

export { SITE_URL, type Locale }

// Same fallback-to-English logic as src/lib/productText.ts on the frontend —
// duplicated rather than shared, since the two projects aren't built
// together, but must stay in sync if that file's behavior changes.
export function localizedProductText(product: Product, locale: Locale) {
  const tr = locale !== 'en' ? product.translations?.[locale] : undefined
  return {
    name: tr?.name || product.name,
    description: tr?.description || product.description,
    idea: tr?.idea || product.idea,
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Prevents the JSON payload from prematurely closing the <script> tag it's
// embedded in (e.g. a product description containing the literal text
// "</script>") — the standard mitigation is escaping every "<" so the
// browser's HTML parser never sees that sequence, which is invisible to
// JSON.parse either way.
function escapeForJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

// Pre-rendered at build time (see scripts/migrate_product_images.cjs) into
// a fixed set of boxes under public/products/** — 1400x1750 is the largest
// available and keeps the real 4:5 photo aspect ratio, which social-card
// unfurlers handle fine (og:image doesn't have to be the 1200x630 landscape
// shape; it just has to match the width/height meta given alongside it).
const OG_IMAGE_WIDTH = 1400
const OG_IMAGE_HEIGHT = 1750

// `base` is either a path on this site or, for photos uploaded through the
// admin panel, already a full address on the image host.
export function productImageUrl(base: string): string {
  const origin = /^https?:\/\//.test(base) ? '' : SITE_URL
  return `${origin}${base}-${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT}.jpg`
}

function availabilitySchema(availability: Product['availability']): string {
  switch (availability) {
    case 'sold_out':
      return 'https://schema.org/OutOfStock'
    case 'coming_soon':
      return 'https://schema.org/PreOrder'
    default:
      return 'https://schema.org/InStock'
  }
}

let cachedTemplate: string | null = null

function loadTemplate(distPath: string): string {
  if (cachedTemplate === null) {
    cachedTemplate = readFileSync(path.join(distPath, 'index.html'), 'utf8')
  }
  return cachedTemplate
}

// Replaces exactly one occurrence of `attrMarker="..."` (so it works for
// both `name="description"` and `property="og:title"` style meta tags)
// without needing a full HTML parser — every tag this touches is a single
// well-formed self-closing <meta>/<link> line in the static template.
//
// The replacement is a FUNCTION, not a template string. String.replace()
// treats "$1", "$2", "$&", "$$" etc. in a *string* replacement specially
// (backreferences), even when nothing about the search side asked for
// that — a product name/description containing a literal "$1" (e.g. "Save
// $1 Today") would silently get swapped for whatever that capture group
// happened to contain (or deleted entirely), corrupting the page. A
// function's return value is always inserted verbatim.
function replaceMetaContent(html: string, attrMarker: string, newContent: string): string {
  const re = new RegExp(`(${attrMarker}[^>]*\\bcontent=")[^"]*(")`)
  return html.replace(re, (_match, before: string, after: string) => `${before}${escapeHtml(newContent)}${after}`)
}

function replaceTag(html: string, pattern: RegExp, replacement: string): string {
  return html.replace(pattern, () => replacement)
}

export interface PageMeta {
  title?: string
  description?: string
  locale?: Locale
  noindex?: boolean
  // The page's path without a language prefix. When given, the page declares
  // its versions in the other languages.
  barePath?: string
  jsonLd?: unknown[]
  // For a link that is made to be shared: its own address, which networks open
  // instead of the canonical one, and its picture (1200x630).
  share?: { url: string; image?: string }
  // Ready-made markup for <head>. Never built from request data.
  headHtml?: string
  // The first photo, shown before the app runs (firstPaint.ts).
  firstPaint?: string
  // What buyers gave a piece, once there are approved reviews of it.
  rating?: { average: number; count: number }
  // What the page says, for anyone who reads it without running scripts:
  // some search engines, link readers, and browsers with scripts turned off.
  plain?: PlainContent
}

export interface PlainContent {
  heading: string
  text?: string
  image?: { url: string; alt: string }
  lines?: string[]
  sections?: { heading?: string; text: string }[]
  links: { name: string; url: string; note?: string }[]
}

function headTags(canonicalUrl: string, page: PageMeta): string {
  const tags = [`<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`]
  if (page.noindex) tags.push('<meta name="robots" content="noindex, follow" />')
  if (page.barePath && !page.noindex) {
    for (const l of SEO_LOCALES) {
      tags.push(`<link rel="alternate" hreflang="${l}" href="${escapeHtml(localizedUrl(page.barePath, l))}" />`)
    }
    tags.push(`<link rel="alternate" hreflang="x-default" href="${escapeHtml(localizedUrl(page.barePath, 'en'))}" />`)
  }
  if (page.headHtml) tags.push(page.headHtml)
  for (const block of page.jsonLd ?? []) {
    tags.push(`<script type="application/ld+json">${escapeForJsonLd(block)}</script>`)
  }
  return tags.map((tag) => `    ${tag}\n`).join('') + '  </head>'
}

function applyLocale(html: string, locale: Locale | undefined): string {
  if (!locale || locale === 'en') return html
  // The product list is fetched early, with the texts of this language.
  return html.replace(/<html lang="[^"]*"/, () => `<html lang="${locale}"`).replace('view=storefront&lang=en', () => `view=storefront&lang=${locale}`)
}

// Every storefront page that isn't a product. With no page details it only
// adds the self-referencing canonical link and leaves the template's generic
// WITD title and description alone.
export function renderGenericPageMeta(distPath: string, canonicalUrl: string, page: PageMeta = {}): string {
  let html = applyLocale(loadTemplate(distPath), page.locale)
  if (page.title) {
    html = replaceTag(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(page.title)}</title>`)
    html = replaceMetaContent(html, 'property="og:title"', page.title)
    html = replaceMetaContent(html, 'name="twitter:title"', page.title)
  }
  if (page.description) {
    html = replaceMetaContent(html, 'name="description"', page.description)
    html = replaceMetaContent(html, 'property="og:description"', page.description)
    html = replaceMetaContent(html, 'name="twitter:description"', page.description)
  }
  if (page.barePath) html = replaceMetaContent(html, 'property="og:url"', page.share?.url ?? canonicalUrl)
  if (page.share?.image) {
    html = replaceMetaContent(html, 'property="og:image"', page.share.image)
    html = replaceMetaContent(html, 'name="twitter:image"', page.share.image)
  }
  html = withBody(html, page)
  return html.replace('</head>', () => headTags(canonicalUrl, page))
}

function withBody(html: string, page: PageMeta): string {
  const extra = [page.firstPaint, page.plain && plainHtml(page.plain)].filter(Boolean)
  return extra.length > 0 ? html.replace('<div id="root"></div>', (root) => [root, ...extra].join('\n    ')) : html
}

function plainHtml({ heading, text, image, lines, sections, links }: PlainContent): string {
  const item = (l: PlainContent['links'][number]) =>
    `<li><a href="${escapeHtml(l.url)}">${escapeHtml(l.name)}</a>${l.note ? ` ${escapeHtml(l.note)}` : ''}</li>`
  return [
    '<noscript><main style="max-width:60rem;margin:0 auto;padding:2rem">',
    `<h1>${escapeHtml(heading)}</h1>`,
    ...(lines ?? []).map((l) => `<p>${escapeHtml(l)}</p>`),
    ...(text ? [`<p>${escapeHtml(text)}</p>`] : []),
    ...(image ? [`<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt)}" width="400" height="500" />`] : []),
    ...(sections ?? []).map((s) => `${s.heading ? `<h2>${escapeHtml(s.heading)}</h2>` : ''}${s.text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p)}</p>`).join('')}`),
    `<ul>${links.map(item).join('')}</ul>`,
    '</main></noscript>',
  ].join('')
}

// A listing page tells search engines which pieces it lists, in order.
export function itemListJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, url: item.url })),
  }
}

export function breadcrumbJsonLd(trail: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((step, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: step.name,
      item: step.url,
    })),
  }
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'WITD — Wake In The Dream',
    url: `${SITE_URL}/`,
    inLanguage: SEO_LOCALES,
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  }
}

function offer(product: Product, url: string) {
  return {
    '@type': 'Offer',
    url,
    priceCurrency: 'CAD',
    price: product.price.toFixed(2),
    availability: availabilitySchema(product.availability),
    itemCondition: 'https://schema.org/NewCondition',
    shippingDetails: { '@id': '#shipping' },
    hasMerchantReturnPolicy: { '@id': '#returns' },
  }
}

// Written once per page; every offer on it points here. Who pays the return
// postage is decided case by case, so no fee is stated: Google would show
// either answer to shoppers as a promise.
function deliveryJsonLd(product: Product) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'OfferShippingDetails',
      '@id': '#shipping',
      shippingRate: { '@type': 'MonetaryAmount', value: shippingFor(product.price), currency: 'CAD' },
      shippingDestination: SHIPS_TO.map((country) => ({ '@type': 'DefinedRegion', addressCountry: country })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'MerchantReturnPolicy',
      '@id': '#returns',
      applicableCountry: SHIPS_TO,
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: RETURN_DAYS,
      returnMethod: 'https://schema.org/ReturnByMail',
    },
  ]
}

// A piece in one colour is a plain Product. In several colours it is a
// ProductGroup whose variants are the colours, each with its own photo and
// its own ?color= link that opens the page on exactly that colour.
function productJsonLd(product: Product, name: string, description: string, canonicalUrl: string, images: string[], rating: PageMeta['rating']) {
  const base = {
    '@context': 'https://schema.org',
    name,
    description,
    url: canonicalUrl,
    brand: { '@type': 'Brand', name: 'WITD' },
    ...(rating && { aggregateRating: { '@type': 'AggregateRating', ratingValue: rating.average, reviewCount: rating.count } }),
  }
  if (product.colors.length < 2) {
    return {
      ...base,
      '@type': 'Product',
      image: images,
      sku: product.sku,
      ...(product.colors[0] ? { color: product.colors[0] } : {}),
      offers: offer(product, canonicalUrl),
    }
  }
  return {
    ...base,
    '@type': 'ProductGroup',
    image: images,
    productGroupID: product.sku,
    variesBy: 'https://schema.org/color',
    hasVariant: product.colors.map((color) => {
      const url = `${canonicalUrl}?color=${encodeURIComponent(color)}`
      return {
        '@type': 'Product',
        name: `${name} — ${color}`,
        description,
        sku: `${product.sku}-${color.replace(/[^A-Za-z0-9]+/g, '-').toUpperCase()}`,
        color,
        image: (product.imagesByColor[color] ?? product.images).map(productImageUrl),
        offers: offer(product, url),
      }
    }),
  }
}

export function renderProductMeta(
  distPath: string,
  product: Product,
  locale: Locale,
  canonicalUrl: string,
  page: PageMeta = {},
): string {
  const { name, description } = localizedProductText(product, locale)
  const title = page.title ?? `${name} — WITD`
  // Cut the way search results cut it anyway, but between two words.
  const metaDescription = description.length > 160 ? `${description.slice(0, 158).replace(/\s+\S*$/, '')}…` : description
  const photos = (product.colors[0] && product.imagesByColor[product.colors[0]]) || product.images
  const images = photos.length > 0 ? photos.map(productImageUrl) : [`${SITE_URL}/assets/og/og-image.png`]

  let html = renderGenericPageMeta(distPath, canonicalUrl, {
    ...page,
    title,
    description: metaDescription,
    locale,
    // Early-access pieces are for people who were given the link.
    noindex: page.noindex || product.visibility === 'unlisted',
    jsonLd: [productJsonLd(product, name, description, canonicalUrl, images, page.rating), ...deliveryJsonLd(product), ...(page.jsonLd ?? [])],
  })
  html = replaceMetaContent(html, 'property="og:type"', 'product')
  html = replaceMetaContent(html, 'property="og:url"', canonicalUrl)
  html = replaceMetaContent(html, 'property="og:image"', images[0])
  html = replaceMetaContent(html, 'property="og:image:width"', String(OG_IMAGE_WIDTH))
  html = replaceMetaContent(html, 'property="og:image:height"', String(OG_IMAGE_HEIGHT))
  html = replaceMetaContent(html, 'name="twitter:image"', images[0])
  return html
}
