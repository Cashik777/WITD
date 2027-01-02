import type { Product } from '@/types/product'

// Facts about the blank garments, read from the supplier's own catalog
// (Printful GET /products/{id}, checked 2026-12-30) and nowhere else. A field
// is left out when the supplier does not publish it, and the product page
// leaves out whatever is missing. Never fill one in by estimate.
export type Fibre =
  | 'cotton'
  | 'combedCotton'
  | 'ringSpunCotton'
  | 'organicCotton'
  | 'polyester'
  | 'recycledPolyester'
  | 'acrylic'
  | 'cottonTwill'

export interface GarmentSpec {
  // Percentages per fibre. Colours that differ are listed in byColor.
  composition: [number, Fibre][]
  compositionByColor?: Record<string, [number, Fibre][]>
  gsm?: number
  ozPerSqYd?: number
  // Keys under "specs.construction" in the translation files.
  construction: string[]
  // Keys under "specs.care"; only when the supplier's own instruction differs
  // from the text stored on the product.
  care?: string
}

const BLANKS: Record<string, GarmentSpec> = {
  // Bella + Canvas 3001
  bc3001: {
    composition: [[100, 'combedCotton']],
    compositionByColor: {
      Ash: [[99, 'combedCotton'], [1, 'polyester']],
      'Athletic Heather': [[90, 'combedCotton'], [10, 'polyester']],
    },
    gsm: 142,
    ozPerSqYd: 4.2,
    construction: ['preShrunk', 'sideSeamed', 'shoulderTaping'],
  },
  // Independent Trading Co. SS4500
  ss4500: {
    composition: [[80, 'cotton'], [20, 'polyester']],
    gsm: 280,
    ozPerSqYd: 8.5,
    construction: ['cottonFace', 'jerseyHood', 'splitStitch', 'twillNeckTape', 'ribbedCuffs', 'metalEyelets'],
  },
  // Independent Trading Co. IND4000
  ind4000: {
    composition: [[70, 'cotton'], [30, 'polyester']],
    compositionByColor: { 'Grey Heather': [[52, 'cotton'], [48, 'polyester']] },
    gsm: 339,
    ozPerSqYd: 10,
    construction: ['fleeceLinedHood', 'doubleStitched', 'ribbedCuffs'],
  },
  // Stanley/Stella STSU278 Sculpter
  stsu278: {
    composition: [[80, 'organicCotton'], [20, 'recycledPolyester']],
    gsm: 500,
    ozPerSqYd: 15,
    construction: ['brushedFleece', 'organicCottonFace', 'doubleHood', 'cottonRib', 'twinNeedle'],
  },
  // Stanley/Stella STSU282 Chaser Vintage
  stsu282: {
    composition: [[80, 'organicCotton'], [20, 'recycledPolyester']],
    gsm: 330,
    ozPerSqYd: 9.7,
    construction: ['garmentDyed', 'brushedFleece', 'organicCottonFace', 'doubleHood', 'kangarooPocket', 'cottonRib'],
  },
  // Stanley/Stella SATU018 Freestyler
  satu018: {
    composition: [[100, 'organicCotton']],
    gsm: 240,
    ozPerSqYd: 7,
    construction: ['sideSeamed', 'twinNeedle'],
  },
  // AS Colour 5082
  as5082: {
    composition: [[100, 'cotton']],
    gsm: 240,
    ozPerSqYd: 7.1,
    construction: ['garmentDyed', 'preShrunk', 'droppedShoulders'],
  },
  // Stanley/Stella SATU020 Blaster 2.0
  satu020: {
    composition: [[100, 'organicCotton']],
    gsm: 200,
    ozPerSqYd: 5.9,
    construction: ['droppedShoulders', 'ribbedCollar'],
  },
  // Cotton Heritage M7580
  m7580: {
    composition: [[65, 'cotton'], [35, 'polyester']],
    compositionByColor: { 'Charcoal Heather': [[55, 'cotton'], [45, 'polyester']] },
    // Not in the supplier's API; 8.5 oz at Blankstyle and eGrandstand, read 2027-01-02.
    gsm: 288,
    ozPerSqYd: 8.5,
    construction: ['cottonFace', 'threeEndFleece', 'elasticWaist', 'crossPockets', 'backPocket', 'ribbedCuffs'],
  },
  // Comfort Colors 1469
  cc1469: {
    composition: [[100, 'ringSpunCotton']],
    gsm: 220,
    ozPerSqYd: 6.5,
    construction: ['garmentDyed', 'lowShrinkage', 'jerseyPockets', 'ribbedCuffs'],
  },
  // Independent Trading Co. PRM50PTPD
  prm50: {
    composition: [[80, 'ringSpunCotton'], [20, 'polyester']],
    gsm: 305,
    ozPerSqYd: 9,
    construction: ['pigmentDyed', 'cottonFace', 'elasticWaist', 'jerseyPockets', 'backPocket', 'ribbedCuffs'],
  },
  // Otto Cap 104-1018
  otto104: {
    composition: [[100, 'cottonTwill']],
    construction: ['preShrunk', 'softCrown', 'sewnEyelets', 'hookLoopClosure'],
  },
  // Comfort Colors CCST0
  ccst0: {
    composition: [[100, 'cottonTwill']],
    // Not in the supplier's API; 8.5 oz at Blankstyle, read 2027-01-02.
    gsm: 288,
    ozPerSqYd: 8.5,
    construction: ['pigmentDyed', 'unstructuredCap', 'meshBack', 'snapback'],
  },
  // Yupoong 1501KC
  yp1501: {
    composition: [[100, 'acrylic']],
    construction: ['hypoallergenic', 'beanieLength'],
    care: 'handWash',
  },
}

const SS4500_SLUGS = [
  'illusion-of-knowing', 'beyond-the-known', 'pure-intention', 'elastic-reality', 'self-written', 'infinite-potential',
  'self-in-others', 'no-excuses', 'just-ask', 'the-art-of-unity', 'cultivating-reality', 'fearless-heart',
  'the-illusion-of-choice', 'beyond-the-comfort-of-ignorance', 'self-made', 'the-law-of-abundance', 'absolute-will',
  'beyond-duality', 'the-art-of-playing', 'who-watches-whom', 'same-cage-different-reality', 'orange-paradise',
  'time-machine', 'the-collective-dream', 'stealing-from-yourself', 'illusion-of-limits', 'stay-the-course',
]
const BC3001_SLUGS = [
  'the-kindest-security-staff-tee', 'the-kindest-security-officer-tee', 'we-are-one-tee', 'i-am-we-tee',
  'life-is-a-reflection-of-what-you-believe-tee', 'snake-catcher-tee', 'live-this-life-tee', 'where-are-we-running-tee',
  'fool-me-if-you-can-tee', 'got-you-tee', 'a-wolf-in-sheep-s-clothing-tee', 'who-is-my-friend-tee', 'witd-logo-tee',
  'unbound', 'only-now', 'the-one', 'the-guide', 'everhome', 'look-again', 'beyond-instinct', 'the-golden-rule',
  'oneness', 'no-limits', 'the-unbearable',
]

const BLANK_BY_SLUG: Record<string, string> = {
  ...Object.fromEntries(SS4500_SLUGS.map((slug) => [slug, 'ss4500'])),
  ...Object.fromEntries(BC3001_SLUGS.map((slug) => [slug, 'bc3001'])),
  'ancient-dream': 'stsu278',
  'the-freedom-to-choose': 'stsu282',
  'witd-hoodie': 'ind4000',
  'everyday-sweatpants': 'm7580',
  'garment-dyed-sweatpants': 'cc1469',
  'pigment-dyed-sweatpants': 'prm50',
  'distressed-dad-hat': 'otto104',
  'sunwashed-trucker-cap': 'ccst0',
  'cuffed-beanie': 'yp1501',
  'cut-your-own-strings-heavyweight-tee': 'satu018',
  'cut-your-own-strings-oversized-faded-tee': 'as5082',
  'cut-your-own-strings-organic-high-neck-tee': 'satu020',
}

// How the artwork gets onto the garment, from the print files on each
// Printful product. 'film' is direct-to-film transfer, 'ink' direct-to-garment.
export type Decoration = 'film' | 'ink' | 'embroidery'

const EMBROIDERED_ONLY = new Set([
  'witd-logo-tee', 'witd-hoodie', 'everyday-sweatpants', 'garment-dyed-sweatpants', 'pigment-dyed-sweatpants',
  'distressed-dad-hat', 'sunwashed-trucker-cap', 'cuffed-beanie',
])
const EMBROIDERED_WITH_INK_BACK = new Set([
  'snake-catcher-tee', 'life-is-a-reflection-of-what-you-believe-tee', 'where-are-we-running-tee',
  'a-wolf-in-sheep-s-clothing-tee',
])

// The photos show only the edge of the sleeve, so the page has to say it.
// From the print files on each Printful product, read 2027-01-02.
const MARK_ON_SLEEVE = new Set([
  'unbound', 'only-now', 'the-one', 'the-guide', 'everhome', 'look-again', 'beyond-instinct', 'the-golden-rule',
  'oneness', 'no-limits', 'the-unbearable',
])

export function hasSleeveMark(product: Pick<Product, 'slug'>): boolean {
  return MARK_ON_SLEEVE.has(product.slug)
}

const TAG_PREFIX = 'blank:'

// A new product shows no spec sheet and no size table (sizeCharts.ts) until
// someone states its blank, by adding it above or by tagging it "blank:ss4500"
// (any key of BLANKS) in the admin panel. A guess here would be a false claim
// about what someone is buying.
export function blankOf(product: Pick<Product, 'slug' | 'tags'>): string | null {
  const tag = product.tags.find((t) => t.toLowerCase().startsWith(TAG_PREFIX))
  const key = tag ? tag.slice(TAG_PREFIX.length).trim().toLowerCase() : BLANK_BY_SLUG[product.slug]
  return key && BLANKS[key] ? key : null
}

// Every product placed by name above; for the page titles the server writes.
export const PLACED_SLUGS = Object.keys(BLANK_BY_SLUG)
export const BLANK_KEYS = Object.keys(BLANKS)

export function garmentSpec(product: Pick<Product, 'slug' | 'tags'>): GarmentSpec | null {
  return BLANKS[blankOf(product) ?? ''] ?? null
}

export function compositionFor(spec: GarmentSpec, color: string | null): [number, Fibre][] {
  return (color && spec.compositionByColor?.[color]) || spec.composition
}

export function decorations(product: Pick<Product, 'slug'>): Decoration[] {
  if (EMBROIDERED_ONLY.has(product.slug)) return ['embroidery']
  if (EMBROIDERED_WITH_INK_BACK.has(product.slug)) return ['embroidery', 'ink']
  return BLANK_BY_SLUG[product.slug] ? ['film'] : []
}
