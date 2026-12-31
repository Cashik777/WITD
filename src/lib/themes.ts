import type { Product } from '@/types/product'

// The ideas behind the pieces, used by "What do you believe?" on the
// homepage, the /meaning pages, the shop filter and the Discover quiz.
// Names and texts live in the translation files under "themes".
export const THEMES = [
  'awakening',
  'freedom',
  'time',
  'illusion',
  'unity',
  'choice',
  'transformation',
  'observer',
  'consciousness',
  'balance',
] as const
export type ThemeId = (typeof THEMES)[number]

export function isTheme(value: string | undefined | null): value is ThemeId {
  return !!value && (THEMES as readonly string[]).includes(value)
}

// Read off each piece's own description and idea text. The first theme is
// the strongest one. The plain logo pieces carry the mark, whose centre is
// the observer (see "The Symbol" on the About page).
//
// To change a piece, or to place a new one, add tags such as "theme:freedom"
// to it in the admin panel: tags win over this list.
const ASSIGNED: Record<string, ThemeId[]> = {
  'the-kindest-security-staff-tee': ['freedom', 'choice'],
  'the-kindest-security-officer-tee': ['freedom', 'choice'],
  'we-are-one-tee': ['unity', 'consciousness'],
  'i-am-we-tee': ['unity', 'consciousness'],
  'life-is-a-reflection-of-what-you-believe-tee': ['consciousness', 'choice'],
  'snake-catcher-tee': ['choice', 'observer'],
  'live-this-life-tee': ['time', 'awakening'],
  'where-are-we-running-tee': ['awakening', 'observer'],
  'fool-me-if-you-can-tee': ['illusion'],
  'got-you-tee': ['illusion', 'consciousness'],
  'a-wolf-in-sheep-s-clothing-tee': ['illusion'],
  'who-is-my-friend-tee': ['choice'],
  'everyday-sweatpants': ['observer'],
  'garment-dyed-sweatpants': ['observer'],
  'pigment-dyed-sweatpants': ['observer'],
  'distressed-dad-hat': ['observer'],
  'sunwashed-trucker-cap': ['observer'],
  'cuffed-beanie': ['observer'],
  'witd-hoodie': ['observer'],
  'witd-logo-tee': ['observer'],
  unbound: ['freedom', 'transformation'],
  'only-now': ['time', 'balance'],
  'the-one': ['choice'],
  'the-guide': ['consciousness', 'choice'],
  everhome: ['consciousness'],
  'look-again': ['observer', 'illusion'],
  'beyond-instinct': ['unity'],
  'the-golden-rule': ['choice'],
  oneness: ['unity', 'awakening'],
  'no-limits': ['freedom', 'illusion'],
  'the-unbearable': ['balance', 'illusion'],
  'illusion-of-knowing': ['illusion', 'observer'],
  'ancient-dream': ['awakening', 'illusion', 'consciousness'],
  'the-freedom-to-choose': ['freedom', 'choice', 'balance'],
  'beyond-the-known': ['freedom', 'transformation'],
  'pure-intention': ['consciousness', 'observer'],
  'elastic-reality': ['awakening', 'freedom'],
  'self-written': ['choice', 'transformation'],
  'infinite-potential': ['transformation', 'time'],
  'self-in-others': ['unity', 'observer'],
  'no-excuses': ['choice', 'time'],
  'just-ask': ['choice'],
  'the-art-of-unity': ['unity', 'balance'],
  'cultivating-reality': ['consciousness', 'transformation'],
  'fearless-heart': ['choice', 'transformation'],
  'the-illusion-of-choice': ['illusion', 'choice'],
  'beyond-the-comfort-of-ignorance': ['awakening', 'transformation'],
  'self-made': ['transformation', 'choice'],
  'the-law-of-abundance': ['transformation', 'consciousness'],
  'absolute-will': ['choice', 'consciousness'],
  'beyond-duality': ['balance', 'observer', 'unity'],
  'the-art-of-playing': ['freedom'],
  'who-watches-whom': ['observer', 'illusion'],
  'same-cage-different-reality': ['awakening', 'illusion', 'freedom'],
  'orange-paradise': ['transformation', 'time'],
  'time-machine': ['time', 'illusion'],
  'the-collective-dream': ['unity', 'consciousness'],
  'stealing-from-yourself': ['unity', 'balance'],
  'illusion-of-limits': ['freedom', 'illusion', 'awakening'],
  'stay-the-course': ['transformation', 'time'],
}

// One quiet color per idea, used only on that idea's own page.
export const THEME_ACCENT: Record<ThemeId, string> = {
  awakening: '#C9A66B',
  freedom: '#8FA3BF',
  time: '#B3A585',
  illusion: '#A593B5',
  unity: '#8FA98F',
  choice: '#C08C7E',
  transformation: '#C39468',
  observer: '#98A6AF',
  consciousness: '#86AAA7',
  balance: '#ABA796',
}

const TAG_PREFIX = 'theme:'

export function productThemes(product: Pick<Product, 'slug' | 'tags'>): ThemeId[] {
  const tagged = product.tags
    .filter((tag) => tag.toLowerCase().startsWith(TAG_PREFIX))
    .map((tag) => tag.slice(TAG_PREFIX.length).trim().toLowerCase())
    .filter(isTheme)
  return tagged.length > 0 ? tagged : (ASSIGNED[product.slug] ?? [])
}

// Ideas that share the most pieces with this one.
export function relatedThemes(products: Product[], theme: ThemeId, limit = 3): ThemeId[] {
  const shared = new Map<ThemeId, number>()
  for (const ids of products.map(productThemes)) {
    if (!ids.includes(theme)) continue
    for (const id of ids) if (id !== theme) shared.set(id, (shared.get(id) ?? 0) + 1)
  }
  return [...shared.entries()]
    .sort((a, b) => b[1] - a[1] || THEMES.indexOf(a[0]) - THEMES.indexOf(b[0]))
    .slice(0, limit)
    .map(([id]) => id)
}

// Pieces for which the theme is the main idea come before those that only
// touch on it.
export function productsForTheme(products: Product[], theme: ThemeId): Product[] {
  return products
    .map((product, order) => ({ product, order, rank: productThemes(product).indexOf(theme) }))
    .filter((entry) => entry.rank !== -1)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((entry) => entry.product)
}
