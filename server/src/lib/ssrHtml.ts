import { readFileSync } from 'fs'
import path from 'path'
import type { Product } from '../models/Product.js'

export const SITE_URL = 'https://wakeinthedream.com'
const LOCALES = ['fr', 'de', 'es'] as const
export type Locale = (typeof LOCALES)[number] | 'en'

// Same fallback-to-English logic as src/lib/productText.ts on the frontend —
// duplicated rather than shared, since the two projects aren't built
// together, but must stay in sync if that file's behavior changes.
function localizedProductText(product: Product, locale: Locale) {
  const tr = locale !== 'en' ? product.translations?.[locale as (typeof LOCALES)[number]] : undefined
  return {
    name: tr?.name || product.name,
    description: tr?.description || product.description,
  }
}

function escapeHtml(value: string): string {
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

function productImageUrl(base: string): string {
  return `${SITE_URL}${base}-${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT}.jpg`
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

// Covers every storefront page that isn't a product: the static template's
// title/description/og/twitter tags describe WITD generically well enough
// for all of them (home, shop, about, cart, etc.) — the one thing worth
// adding per-page is a self-referencing canonical, so each locale/path
// combination points at itself instead of every URL defaulting to
// whatever the raw template happened to say.
export function renderGenericPageMeta(distPath: string, canonicalUrl: string): string {
  let html = loadTemplate(distPath)
  const insertion = `    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />\n  </head>`
  html = html.replace('</head>', () => insertion)
  return html
}

export function renderProductMeta(
  distPath: string,
  product: Product,
  locale: Locale,
  canonicalUrl: string,
): string {
  let html = loadTemplate(distPath)
  const { name, description } = localizedProductText(product, locale)
  const title = `${name} — WITD`
  // Truncated the way search snippets get truncated anyway — keeps the
  // meta description from running on for the longest product descriptions
  // in the catalog.
  const metaDescription = description.length > 160 ? `${description.slice(0, 157)}...` : description
  const firstColorImages = product.colors[0] ? product.imagesByColor[product.colors[0]] : undefined
  const imageBase = firstColorImages?.[0] ?? product.images[0]
  const imageUrl = imageBase ? productImageUrl(imageBase) : `${SITE_URL}/assets/og/og-image.png`

  html = replaceTag(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
  html = replaceMetaContent(html, 'name="description"', metaDescription)
  html = replaceMetaContent(html, 'property="og:title"', title)
  html = replaceMetaContent(html, 'property="og:description"', metaDescription)
  html = replaceMetaContent(html, 'property="og:type"', 'product')
  html = replaceMetaContent(html, 'property="og:url"', canonicalUrl)
  html = replaceMetaContent(html, 'property="og:image"', imageUrl)
  html = replaceMetaContent(html, 'property="og:image:width"', String(OG_IMAGE_WIDTH))
  html = replaceMetaContent(html, 'property="og:image:height"', String(OG_IMAGE_HEIGHT))
  html = replaceMetaContent(html, 'name="twitter:title"', title)
  html = replaceMetaContent(html, 'name="twitter:description"', metaDescription)
  html = replaceMetaContent(html, 'name="twitter:image"', imageUrl)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description,
    image: [imageUrl],
    sku: product.sku,
    url: canonicalUrl,
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'CAD',
      price: product.price.toFixed(2),
      availability: availabilitySchema(product.availability),
      itemCondition: 'https://schema.org/NewCondition',
    },
  }

  const headInsertion =
    `    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />\n` +
    `    <script type="application/ld+json">${escapeForJsonLd(jsonLd)}</script>\n  </head>`
  html = html.replace('</head>', () => headInsertion)

  return html
}
