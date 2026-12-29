// What the storefront puts in front of people, in what order. Edited in the
// admin panel (Homepage tab) and stored as one JSON value, so changing the
// homepage never needs a deploy. Everything here is presentation only: it
// can't change a price, a variant or whether something can be bought.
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
}

const MAX_SLUGS = 200

function slugList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback
  const clean = value.filter((v): v is string => typeof v === 'string' && /^[a-z0-9-]{1,120}$/.test(v))
  return [...new Set(clean)].slice(0, MAX_SLUGS)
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
  }
}
