import { FIRST_DROP, ORIGIN } from '../data/brandStory.js'

// What the storefront puts in front of people, in what order. Edited in the
// admin panel (Homepage tab) and stored as one JSON value, so changing the
// homepage never needs a deploy. Everything here is presentation only: it
// can't change a price, a variant or whether something can be bought.
export type Label = 'founders_choice' | 'signature' | 'featured'
export type CommunityState = 'soon' | 'waitlist' | 'live'
// One text per storefront language; a missing one falls back to English.
export type LocalText = Partial<Record<'en' | 'fr' | 'de' | 'es', string>>

// A curated release with its own page. Nothing in it is ever filled in
// automatically: a drop without a date simply shows none.
export interface Drop {
  slug: string
  number: string
  title: string
  // YYYY-MM-DD, or empty.
  date: string
  manifesto: LocalText
  products: string[]
  themes: string[]
  // Base addresses, as returned by the admin panel's photo upload.
  photos: string[]
  published: boolean
}

// A real customer's photo, shown with their permission.
export interface CustomerPhoto {
  photo: string
  name: string
  product: string
}

// Further views of a piece, for what the ready-made photos can't show. A photo
// is a base address like any other; a video is a file in our photo storage.
export type MediaKind = 'side' | 'fabric' | 'label' | 'packaging' | 'video'
export interface ProductMedia {
  product: string
  kind: MediaKind
  url: string
}

export interface Merchandising {
  // The garment on the homepage's first screen.
  heroSlug: string
  // Empty means "pick automatically": the most recently added pieces.
  newDrop: string[]
  featured: string[]
  // Products listed here come first (in this order) under the shop's
  // "Featured" sort; everything else follows, newest first.
  catalogOrder: string[]
  // Only what is listed here is ever called a bestseller. There is no
  // automatic guess, because the store must be able to back the claim up.
  bestsellers: string[]
  // Pieces whose artwork is on the back: their cards open on the back photo.
  backFirst: string[]
  // How many days after being added a piece still carries the NEW badge.
  newWindowDays: number
  // The color a piece is shown in first, everywhere. Supplier variants and
  // the order they are stored in stay exactly as they are.
  featuredColors: Record<string, string>
  // Shown on a card only for the pieces listed here.
  labels: Record<string, Label>
  // Collections the owner fills by hand. The ones that follow from what a
  // garment is made of are worked out in src/lib/collections.ts.
  collections: { essentials: string[]; signature: string[] }
  // Newest first.
  drops: Drop[]
  community: CommunityState
  // Who the community lets in: for how many days after an order (0: for good),
  // and whether a full refund takes the access back.
  communityAccess: { days: number; endsWithRefund: boolean }
  gallery: CustomerPhoto[]
  media: ProductMedia[]
  // Why the brand exists, in the owner's words. Hidden while empty.
  origin: LocalText
}

export const DEFAULT_MERCHANDISING: Merchandising = {
  heroSlug: 'ancient-dream',
  newDrop: [],
  featured: ['ancient-dream', 'we-are-one-tee', 'the-freedom-to-choose', 'snake-catcher-tee', 'garment-dyed-sweatpants', 'only-now'],
  catalogOrder: [
    'ancient-dream',
    'we-are-one-tee',
    'the-freedom-to-choose',
    'snake-catcher-tee',
    'only-now',
    'illusion-of-limits',
    'garment-dyed-sweatpants',
    'got-you-tee',
    'everhome',
    'beyond-duality',
    'the-kindest-security-staff-tee',
    'sunwashed-trucker-cap',
  ],
  bestsellers: [],
  backFirst: [
    'snake-catcher-tee',
    'life-is-a-reflection-of-what-you-believe-tee',
    'where-are-we-running-tee',
    'a-wolf-in-sheep-s-clothing-tee',
    'the-freedom-to-choose',
    'illusion-of-knowing',
    'beyond-the-known',
    'pure-intention',
    'elastic-reality',
    'self-written',
    'infinite-potential',
    'self-in-others',
    'no-excuses',
    'just-ask',
    'the-art-of-unity',
    'cultivating-reality',
    'fearless-heart',
    'the-illusion-of-choice',
    'beyond-the-comfort-of-ignorance',
    'self-made',
    'the-law-of-abundance',
    'absolute-will',
    'beyond-duality',
    'the-art-of-playing',
    'who-watches-whom',
    'same-cage-different-reality',
    'orange-paradise',
    'time-machine',
    'the-collective-dream',
    'stealing-from-yourself',
    'illusion-of-limits',
    'stay-the-course',
  ],
  newWindowDays: 30,
  // Chosen by eye, for how clearly the artwork reads on each color.
  featuredColors: {
    'illusion-of-knowing': 'Alpine Green',
    'beyond-the-known': 'Classic Navy',
    'infinite-potential': 'Bone',
    'self-in-others': 'White',
    'cultivating-reality': 'White',
    'fearless-heart': 'Grey Heather',
    'the-illusion-of-choice': 'White',
    'self-made': 'Classic Navy',
    'absolute-will': 'White',
    'beyond-duality': 'Bone',
    'orange-paradise': 'Alpine Green',
    'the-collective-dream': 'Grey Heather',
    'stealing-from-yourself': 'White',
    'stay-the-course': 'Storm Blue',
    'just-ask': 'Purple',
    'snake-catcher-tee': 'White',
    'fool-me-if-you-can-tee': 'White',
    'witd-logo-tee': 'White',
    unbound: 'Vintage White',
    'the-one': 'White',
    'the-golden-rule': 'Silver',
    oneness: 'Vintage White',
    'no-limits': 'Oxblood Black',
    'the-unbearable': 'Navy',
  },
  labels: {},
  collections: { essentials: [], signature: [] },
  drops: [FIRST_DROP],
  community: 'waitlist',
  communityAccess: { days: 0, endsWithRefund: false },
  gallery: [],
  media: [],
  origin: ORIGIN,
}

const MAX_SLUGS = 200

function slugList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback
  const clean = value.filter((v): v is string => typeof v === 'string' && /^[a-z0-9-]{1,120}$/.test(v))
  return [...new Set(clean)].slice(0, MAX_SLUGS)
}

const LANGUAGES = ['en', 'fr', 'de', 'es'] as const
const LABELS: Label[] = ['founders_choice', 'signature', 'featured']
const isSlug = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,120}$/.test(v)
const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
// Only our own photos: a path on this site or an upload in our photo storage.
const isPhoto = (v: unknown): v is string =>
  typeof v === 'string' && /^(https:\/\/[a-z0-9-]+\.r2\.dev)?(\/[\w-][\w.-]*){2,}$/.test(v) && v.length < 300

function slugMap<T>(value: unknown, fallback: Record<string, T>, read: (v: unknown) => T | undefined): Record<string, T> {
  if (!isObject(value)) return fallback
  const clean = Object.entries(value).flatMap(([slug, v]) => {
    const item = isSlug(slug) ? read(v) : undefined
    return item === undefined ? [] : [[slug, item] as const]
  })
  return Object.fromEntries(clean.slice(0, MAX_SLUGS))
}

function localText(value: unknown): LocalText {
  if (!isObject(value)) return {}
  return Object.fromEntries(LANGUAGES.map((l) => [l, text(value[l], 4000)] as const).filter(([, v]) => v))
}

function dropList(value: unknown): Drop[] {
  if (!Array.isArray(value)) return []
  const drops = value.filter(isObject).flatMap((d): Drop[] => {
    const title = text(d.title, 120)
    if (!isSlug(d.slug) || !title) return []
    return [
      {
        slug: d.slug,
        number: text(d.number, 12),
        title,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(d.date)) ? String(d.date) : '',
        manifesto: localText(d.manifesto),
        products: slugList(d.products, []),
        themes: slugList(d.themes, []),
        photos: (Array.isArray(d.photos) ? d.photos : []).filter(isPhoto).slice(0, 24),
        published: d.published === true,
      },
    ]
  })
  return drops.filter((d, i) => drops.findIndex((o) => o.slug === d.slug) === i).slice(0, 50)
}

function customerPhotos(value: unknown): CustomerPhoto[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(isObject)
    .flatMap((g) =>
      isPhoto(g.photo) ? [{ photo: g.photo, name: text(g.name, 60), product: isSlug(g.product) ? g.product : '' }] : []
    )
    .slice(0, 60)
}

const MEDIA_KINDS: MediaKind[] = ['side', 'fabric', 'label', 'packaging', 'video']
const isVideo = (v: unknown): v is string =>
  typeof v === 'string' && /^https:\/\/[a-z0-9-]+\.r2\.dev\/uploads\/[0-9a-f-]{36}\.(mp4|webm)$/.test(v)

function productMedia(value: unknown): ProductMedia[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(isObject)
    .flatMap((m): ProductMedia[] => {
      const kind = MEDIA_KINDS.find((k) => k === m.kind)
      const fits = kind === 'video' ? isVideo(m.url) : isPhoto(m.url) && !isVideo(m.url)
      return kind && fits && isSlug(m.product) ? [{ product: m.product, kind, url: m.url as string }] : []
    })
    .slice(0, 300)
}

function communityAccess(value: unknown): Merchandising['communityAccess'] {
  const v = isObject(value) ? value : {}
  const days = Number(v.days)
  return { days: Number.isInteger(days) && days > 0 && days <= 3650 ? days : 0, endsWithRefund: v.endsWithRefund === true }
}

// Accepts whatever was stored or posted and always returns something the
// storefront can use, so a half-written value can't break the homepage.
export function normalizeMerchandising(raw: unknown): Merchandising {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Merchandising, unknown>>
  const d = DEFAULT_MERCHANDISING
  const days = Number(v.newWindowDays)
  return {
    heroSlug: slugList([v.heroSlug], [])[0] ?? d.heroSlug,
    newDrop: slugList(v.newDrop, d.newDrop),
    featured: slugList(v.featured, d.featured),
    catalogOrder: slugList(v.catalogOrder, d.catalogOrder),
    bestsellers: slugList(v.bestsellers, d.bestsellers),
    backFirst: slugList(v.backFirst, d.backFirst),
    newWindowDays:
      v.newWindowDays !== undefined && Number.isInteger(days) && days >= 0 && days <= 365 ? days : d.newWindowDays,
    featuredColors: slugMap(v.featuredColors, d.featuredColors, (c) => text(c, 60) || undefined),
    labels: slugMap(v.labels, d.labels, (l) => LABELS.find((known) => known === l)),
    collections: {
      essentials: slugList(isObject(v.collections) ? v.collections.essentials : undefined, d.collections.essentials),
      signature: slugList(isObject(v.collections) ? v.collections.signature : undefined, d.collections.signature),
    },
    // Saved before drops and the origin text existed: the ones that ship with
    // the shop. Saved empty: the owner took them down, and they stay down.
    drops: v.drops === undefined ? d.drops : dropList(v.drops),
    community: (['soon', 'waitlist', 'live'] as const).find((c) => c === v.community) ?? d.community,
    communityAccess: communityAccess(v.communityAccess),
    gallery: customerPhotos(v.gallery),
    media: productMedia(v.media),
    origin: v.origin === undefined ? d.origin : localText(v.origin),
  }
}

// The settings as shoppers get them: a drop that isn't published yet must not
// be readable by anyone who looks at the address the storefront loads.
export function publicMerchandising(m: Merchandising): Merchandising {
  return { ...m, drops: (m.drops ?? []).filter((d) => d.published) }
}

// The same reordering the storefront does (src/lib/merchandising.ts), for
// what the server says about a piece: preloads, link previews, search data.
export function withFeaturedColor<T extends { slug: string; colors: string[] }>(
  product: T,
  { featuredColors }: Partial<Pick<Merchandising, 'featuredColors'>>
): T {
  const color = featuredColors?.[product.slug]
  if (!color || !product.colors.includes(color)) return product
  return { ...product, colors: [color, ...product.colors.filter((c) => c !== color)] }
}
