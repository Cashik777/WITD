import { existsSync, readFileSync } from 'fs'
import path from 'path'

export const SITE_URL = 'https://wakeinthedream.com'
export const SEO_LOCALES = ['en', 'fr', 'de', 'es'] as const
export type Locale = (typeof SEO_LOCALES)[number]

// The storefront's own translated page titles, theme texts and category
// names. Vite writes them to dist/seo/<locale>.json at build time (see
// vite.config.ts), so what a search engine reads is always the same text the
// visitor sees, with no second copy to keep in step.
export interface SeoStrings {
  meta: Record<string, string>
  themes: Record<string, { name: string; body: string }>
  categories: Record<string, string>
  quiz?: { shareText: string; wear: Record<string, string> }
}

const cache = new Map<string, SeoStrings | null>()

export function seoStrings(distPath: string, locale: Locale): SeoStrings | null {
  const file = path.join(distPath, 'seo', `${locale}.json`)
  if (!cache.has(file)) {
    cache.set(file, existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as SeoStrings) : null)
  }
  return cache.get(file) ?? null
}

export function localizedUrl(barePath: string, locale: Locale): string {
  const prefix = locale === 'en' ? '' : `/${locale}`
  return `${SITE_URL}${prefix}${barePath === '/' ? '' : barePath}`
}

export function categorySlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

export interface PageSeo {
  titleKey: string
  descriptionKey?: string
  // Personal or one-off pages have nothing for a search engine to show.
  noindex?: boolean
}

// Every fixed one-segment page of the storefront. Mirrors StorefrontRoutes in
// src/App.tsx: a page missing here is served with a 404 status.
export const STATIC_PAGE_SEO: Record<string, PageSeo> = {
  '': { titleKey: 'homeTitle', descriptionKey: 'homeDescription' },
  shop: { titleKey: 'shopTitle', descriptionKey: 'shopDescription' },
  meaning: { titleKey: 'meaningTitle', descriptionKey: 'meaningDescription' },
  discover: { titleKey: 'discoverTitle', descriptionKey: 'discoverDescription' },
  about: { titleKey: 'aboutTitle', descriptionKey: 'aboutDescription' },
  help: { titleKey: 'helpTitle', descriptionKey: 'helpDescription' },
  community: { titleKey: 'communityTitle', descriptionKey: 'communityDescription' },
  privacy: { titleKey: 'privacyTitle', descriptionKey: 'privacyDescription' },
  terms: { titleKey: 'termsTitle', descriptionKey: 'termsDescription' },
  wishlist: { titleKey: 'wishlistTitle', noindex: true },
  cart: { titleKey: 'cartTitle', noindex: true },
  checkout: { titleKey: 'checkoutTitle', noindex: true },
  'order-confirmation': { titleKey: 'orderConfirmedTitle', noindex: true },
  verify: { titleKey: 'verifyPurchaseTitle', noindex: true },
  search: { titleKey: 'searchTitle', noindex: true },
  account: { titleKey: 'accountTitle', noindex: true },
  '404': { titleKey: 'notFoundTitle', noindex: true },
}
