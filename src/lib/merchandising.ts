import type { Label, MediaKind, Product, ProductMedia } from '@/types/product'
import type { Locale } from '@/lib/locale'
import { garmentCollections } from './collections'

// Mirrors server/src/lib/merchandising.ts, which owns the defaults.
export type { Label, MediaKind, ProductMedia }
export type CommunityState = 'soon' | 'waitlist' | 'live'
export type LocalText = Partial<Record<Locale, string>>

export interface Drop {
  slug: string
  number: string
  title: string
  date: string
  manifesto: LocalText
  products: string[]
  themes: string[]
  photos: string[]
  published: boolean
}

export interface CustomerPhoto {
  photo: string
  name: string
  product: string
}

export interface Merchandising {
  heroSlug: string
  newDrop: string[]
  featured: string[]
  catalogOrder: string[]
  bestsellers: string[]
  backFirst: string[]
  newWindowDays: number
  featuredColors: Record<string, string>
  labels: Record<string, Label>
  collections: { essentials: string[]; signature: string[] }
  drops: Drop[]
  community: CommunityState
  communityAccess: { days: number; endsWithRefund: boolean }
  gallery: CustomerPhoto[]
  media: ProductMedia[]
  origin: LocalText
}

// Only stands in while the real settings can't be reached.
export const FALLBACK_MERCHANDISING: Merchandising = {
  heroSlug: 'ancient-dream',
  newDrop: [],
  featured: [],
  catalogOrder: [],
  bestsellers: [],
  backFirst: [],
  newWindowDays: 30,
  featuredColors: {},
  labels: {},
  collections: { essentials: [], signature: [] },
  drops: [],
  community: 'waitlist',
  communityAccess: { days: 0, endsWithRefund: false },
  gallery: [],
  media: [],
  origin: {},
}

export const localText = (text: LocalText, locale: Locale): string => text[locale] || text.en || ''

const DAY_MS = 24 * 60 * 60 * 1000

export function isWithinNewWindow(createdAt: string | undefined, days: number, now = Date.now()): boolean {
  const added = createdAt ? Date.parse(createdAt) : NaN
  return Number.isFinite(added) && added <= now && now - added < days * DAY_MS
}

// Everything that shows a piece starts with its first color, so putting the
// chosen one there is all it takes. What can be bought is not touched.
function featuredFirst(colors: string[], color: string | undefined): string[] {
  return color && colors.includes(color) ? [color, ...colors.filter((c) => c !== color)] : colors
}

// NEW and BESTSELLER are decided here, once, for the whole storefront: NEW by
// the date the piece was added, BESTSELLER only by the admin's own list.
export function applyMerchandising(products: Product[], m: Merchandising, now = Date.now()): Product[] {
  const rank = new Map(m.catalogOrder.map((slug, i) => [slug, i]))
  const byAge = (a: Product, b: Product) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
  return products
    .map((p) => ({
      ...p,
      colors: featuredFirst(p.colors, m.featuredColors[p.slug]),
      label: m.labels[p.slug],
      collections: garmentCollections(p, m.collections),
      new: isWithinNewWindow(p.createdAt, m.newWindowDays, now),
      bestseller: m.bestsellers.includes(p.slug),
      media: m.media.filter((x) => x.product === p.slug),
      leadsWithBack: m.backFirst.includes(p.slug),
    }))
    .sort((a, b) => (rank.get(a.slug) ?? Infinity) - (rank.get(b.slug) ?? Infinity) || byAge(a, b))
}

// Slugs in the admin's order, skipping any that no longer exist.
export function pick(products: Product[], slugs: string[]): Product[] {
  return slugs.map((slug) => products.find((p) => p.slug === slug)).filter((p): p is Product => Boolean(p))
}

export function newDropProducts(products: Product[], m: Merchandising, limit: number): Product[] {
  if (m.newDrop.length > 0) return pick(products, m.newDrop).slice(0, limit)
  const curated = pick(products, m.drops[0]?.products ?? [])
  if (curated.length > 0) return curated.slice(0, limit)
  return [...products].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, limit)
}
