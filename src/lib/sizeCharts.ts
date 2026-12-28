// Real manufacturer measurements, pulled from Printful's own size-guide
// pages (printful.com/custom-products/size-guide?productId=<catalog id>)
// for each distinct blank this catalog actually prints on — not one generic
// chart reused for every product. Values are the "Measure Yourself" (body)
// figures Printful publishes where available, in inches; cm is derived at
// render time the same way SizeGuideModal already does for the unit toggle,
// never hand-maintained as a second table.
//
// Keyed by product slug, not category: "Hoodies" alone spans four different
// blanks (Independent SS4500/IND4000, Stanley/Stella Sculpter/Chaser) with
// different real measurements, so category isn't precise enough. Every slug
// not listed here falls back to DEFAULT_CHART (Bella+Canvas 3001, the one
// blank behind all 24 T-Shirts) — new non-tee products need an entry added
// here, same as providerVariantMappings needs filling in for fulfillment.
export type MeasurementKey = 'chest' | 'length' | 'sleeve' | 'waist' | 'inseam' | 'headCircumference'

export interface SizeChart {
  // Row order. 'One size' for accessories that aren't sized at all.
  sizes: string[]
  // Which columns to render, in order — a t-shirt doesn't have "inseam",
  // sweatpants don't have "chest", so this varies per garment rather than
  // always showing a fixed set of columns.
  measurements: MeasurementKey[]
  // size -> measurement -> inches, as a single value or a [min, max] range —
  // Printful itself publishes some as one and some as the other per garment.
  values: Record<string, Partial<Record<MeasurementKey, [number] | [number, number]>>>
  // Garment-specific caveat (e.g. Stanley/Stella's European sizing running
  // small) — optional, shown under the table instead of a one-size-fits-all
  // assumed claim about fit.
  footnoteKey?: string
}

// No official Printful chart for a few one-size accessories (snapback caps
// are adjustable, not spec'd) — noteKey-only entries skip the table and
// just explain that instead of showing fabricated numbers.
export interface SizeNote {
  noteKey: string
}

export const DEFAULT_CHART: SizeChart = {
  // Bella + Canvas 3001 — all 24 T-Shirts.
  sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'],
  measurements: ['chest', 'length'],
  values: {
    XS: { chest: [31, 34], length: [27] },
    S: { chest: [34, 37], length: [28] },
    M: { chest: [38, 41], length: [29] },
    L: { chest: [42, 45], length: [30] },
    XL: { chest: [46, 49], length: [31] },
    '2XL': { chest: [50, 53], length: [32] },
    '3XL': { chest: [54, 57], length: [33] },
    '4XL': { chest: [58, 61], length: [34] },
    '5XL': { chest: [62, 65], length: [35] },
  },
  footnoteKey: 'product.sizeGuideFootnoteTee',
}

const SS4500: SizeChart = {
  // Independent Trading Co. SS4500 — the main hoodie blank.
  sizes: ['S', 'M', 'L', 'XL', '2XL'],
  measurements: ['chest', 'length', 'sleeve'],
  values: {
    S: { chest: [34, 37], length: [28], sleeve: [34.5] },
    M: { chest: [38, 41], length: [29], sleeve: [35.5] },
    L: { chest: [42, 45], length: [30], sleeve: [36.5] },
    XL: { chest: [46, 49], length: [31], sleeve: [37.5] },
    '2XL': { chest: [50, 53], length: [32], sleeve: [38.5] },
  },
}

const IND4000: SizeChart = {
  // Independent Trading Co. IND4000 — witd-hoodie only.
  sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
  measurements: ['chest', 'length', 'sleeve'],
  values: {
    XS: { chest: [20.5], length: [27.5], sleeve: [34.5] },
    S: { chest: [21], length: [28.5], sleeve: [35.5] },
    M: { chest: [23], length: [29.5], sleeve: [36.5] },
    L: { chest: [24.5], length: [30.5], sleeve: [37.5] },
    XL: { chest: [26.5], length: [31.5], sleeve: [38.5] },
    '2XL': { chest: [27.5], length: [32.5], sleeve: [39.5] },
    '3XL': { chest: [28.5], length: [33.5], sleeve: [40.5] },
  },
}

const STANLEY_STELLA_SCULPTER: SizeChart = {
  // Stanley/Stella Sculpter (STSU278) — ancient-dream only.
  sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
  measurements: ['chest', 'length', 'sleeve'],
  values: {
    XS: { chest: [25, 28], length: [23.5], sleeve: [20] },
    S: { chest: [29, 32], length: [25.25], sleeve: [21.75] },
    M: { chest: [33, 36], length: [26.5], sleeve: [22.5] },
    L: { chest: [33, 36], length: [27.5], sleeve: [23.25] },
    XL: { chest: [37, 40], length: [28.75], sleeve: [23.5] },
    '2XL': { chest: [44, 46], length: [29.75], sleeve: [23.5] },
    '3XL': { chest: [47, 49], length: [30.75], sleeve: [23.5] },
  },
  footnoteKey: 'product.sizeGuideRunsSmall',
}

const STANLEY_STELLA_CHASER: SizeChart = {
  // Stanley/Stella Chaser (STSU282) — the-freedom-to-choose only.
  sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
  measurements: ['chest', 'length', 'sleeve'],
  values: {
    XS: { chest: [31, 34], length: [26], sleeve: [22.25] },
    S: { chest: [35, 38], length: [26.75], sleeve: [22.75] },
    M: { chest: [39, 41], length: [27.5], sleeve: [23] },
    L: { chest: [42, 45], length: [28.25], sleeve: [23.5] },
    XL: { chest: [46, 48], length: [29.5], sleeve: [23.75] },
    '2XL': { chest: [49, 51], length: [30.5], sleeve: [24] },
    '3XL': { chest: [52, 54], length: [31.5], sleeve: [24.25] },
  },
  footnoteKey: 'product.sizeGuideRunsSmall',
}

const COTTON_HERITAGE_M7580: SizeChart = {
  // everyday-sweatpants only.
  sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL'],
  measurements: ['waist', 'inseam'],
  values: {
    XS: { waist: [28], inseam: [28] },
    S: { waist: [30], inseam: [29] },
    M: { waist: [32], inseam: [30] },
    L: { waist: [34], inseam: [31] },
    XL: { waist: [36], inseam: [32] },
    '2XL': { waist: [38], inseam: [33] },
  },
}

const COMFORT_COLORS_1469: SizeChart = {
  // garment-dyed-sweatpants only.
  sizes: ['S', 'M', 'L', 'XL', '2XL'],
  measurements: ['waist', 'inseam'],
  values: {
    S: { waist: [15], inseam: [27.75] },
    M: { waist: [16], inseam: [28.25] },
    L: { waist: [17], inseam: [28.75] },
    XL: { waist: [18], inseam: [29.25] },
    '2XL': { waist: [19.5], inseam: [29.75] },
  },
}

const INDEPENDENT_PRM50PTPD: SizeChart = {
  // pigment-dyed-sweatpants only.
  sizes: ['S', 'M', 'L', 'XL', '2XL'],
  measurements: ['waist', 'inseam'],
  values: {
    S: { waist: [28, 31], inseam: [29.5] },
    M: { waist: [31, 33], inseam: [30] },
    L: { waist: [33, 35], inseam: [30] },
    XL: { waist: [35, 38], inseam: [30.5] },
    '2XL': { waist: [38, 42], inseam: [30.5] },
  },
}

const STANLEY_STELLA_FREESTYLER: SizeChart = {
  // Stanley/Stella SATU018/STTU788 Freestyler Heavyweight —
  // cut-your-own-strings-heavyweight-tee only. Printful's own product
  // description calls out the heavier fabric and a classic crew neck/
  // set-in sleeves, nothing oversized — true to size, like every other tee
  // here (see product.fit on this one).
  sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL'],
  measurements: ['chest', 'length', 'sleeve'],
  values: {
    XS: { chest: [35, 38], length: [28.25], sleeve: [9.5] },
    S: { chest: [39, 41], length: [29.25], sleeve: [9.75] },
    M: { chest: [42, 45], length: [30], sleeve: [9.75] },
    L: { chest: [46, 48], length: [30.75], sleeve: [10] },
    XL: { chest: [49, 51], length: [32], sleeve: [10.25] },
    '2XL': { chest: [52, 54], length: [32.75], sleeve: [10.5] },
  },
}

const AS_COLOUR_OVERSIZED_FADED: SizeChart = {
  // AS Colour 5082 — cut-your-own-strings-oversized-faded-tee only.
  // Printful's own size table reports chest as "Width" (garment measured
  // flat, i.e. half the chest circumference) rather than "Chest" like every
  // other chart here — doubled below so this column means the same thing
  // as everyone else's "chest" instead of silently being half of it.
  sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
  measurements: ['chest', 'length', 'sleeve'],
  values: {
    S: { chest: [40], length: [27.75], sleeve: [9] },
    M: { chest: [43], length: [29], sleeve: [9.5] },
    L: { chest: [46.5], length: [30.5], sleeve: [9.5] },
    XL: { chest: [49.5], length: [31.75], sleeve: [10.25] },
    '2XL': { chest: [52.5], length: [33.25], sleeve: [10.8] },
    '3XL': { chest: [56], length: [34], sleeve: [11] },
  },
  // Printful's own listing for this blank describes it as a genuinely
  // oversized/loose-fit cut — unlike every Bella+Canvas tee elsewhere in
  // this catalog, "size down for a closer fit" is actually true here.
  footnoteKey: 'product.sizeGuideOversizedFit',
}

const STANLEY_STELLA_HIGH_NECK: SizeChart = {
  // Stanley/Stella SATU020 Organic Oversized High Neck Blaster 2.0 —
  // cut-your-own-strings-organic-high-neck-tee only. Printful's own listing
  // explicitly describes this blank as an oversized fit with dropped
  // shoulders.
  sizes: ['S', 'M', 'L', 'XL', '2XL'],
  measurements: ['chest', 'length', 'sleeve'],
  values: {
    S: { chest: [39], length: [28.74], sleeve: [9.45] },
    M: { chest: [43], length: [29.53], sleeve: [9.65] },
    L: { chest: [47], length: [30.31], sleeve: [9.84] },
    XL: { chest: [51], length: [31.5], sleeve: [10.04] },
    '2XL': { chest: [55], length: [32.48], sleeve: [10.24] },
  },
  footnoteKey: 'product.sizeGuideOversizedFit',
}

const OTTO_CAP_DAD_HAT: SizeChart = {
  // distressed-dad-hat only.
  sizes: ['One size'],
  measurements: ['headCircumference'],
  values: { 'One size': { headCircumference: [19, 22] } },
}

const YUPOONG_BEANIE: SizeChart = {
  // cuffed-beanie only.
  sizes: ['One size'],
  measurements: ['headCircumference'],
  values: { 'One size': { headCircumference: [20.75, 23] } },
}

const SIZE_CHARTS_BY_SLUG: Record<string, SizeChart> = {
  'illusion-of-knowing': SS4500,
  'beyond-the-known': SS4500,
  'pure-intention': SS4500,
  'elastic-reality': SS4500,
  'self-written': SS4500,
  'infinite-potential': SS4500,
  'self-in-others': SS4500,
  'no-excuses': SS4500,
  'just-ask': SS4500,
  'the-art-of-unity': SS4500,
  'cultivating-reality': SS4500,
  'fearless-heart': SS4500,
  'the-illusion-of-choice': SS4500,
  'beyond-the-comfort-of-ignorance': SS4500,
  'self-made': SS4500,
  'the-law-of-abundance': SS4500,
  'absolute-will': SS4500,
  'beyond-duality': SS4500,
  'the-art-of-playing': SS4500,
  'who-watches-whom': SS4500,
  'same-cage-different-reality': SS4500,
  'orange-paradise': SS4500,
  'witd-hoodie': IND4000,
  'ancient-dream': STANLEY_STELLA_SCULPTER,
  'the-freedom-to-choose': STANLEY_STELLA_CHASER,
  'everyday-sweatpants': COTTON_HERITAGE_M7580,
  'garment-dyed-sweatpants': COMFORT_COLORS_1469,
  'pigment-dyed-sweatpants': INDEPENDENT_PRM50PTPD,
  'distressed-dad-hat': OTTO_CAP_DAD_HAT,
  'cuffed-beanie': YUPOONG_BEANIE,
  'cut-your-own-strings-heavyweight-tee': STANLEY_STELLA_FREESTYLER,
  'cut-your-own-strings-oversized-faded-tee': AS_COLOUR_OVERSIZED_FADED,
  'cut-your-own-strings-organic-high-neck-tee': STANLEY_STELLA_HIGH_NECK,
}

// Printful doesn't publish spec'd measurements for this one (adjustable
// snapback) — a note instead of a table beats inventing numbers.
const SIZE_NOTES_BY_SLUG: Record<string, SizeNote> = {
  'sunwashed-trucker-cap': { noteKey: 'product.sizeGuideOneSizeAdjustable' },
}

// category is the safety net: a hoodie slug someone forgets to add here
// (like the 15 that silently showed tee sizing up to 5XL before this fix)
// still lands on the real hoodie range instead of the T-shirt chart — wrong
// by a size or two at worst, never wrong by a whole garment category.
export function getSizeChart(slug: string, category?: string): SizeChart | SizeNote {
  if (SIZE_NOTES_BY_SLUG[slug]) return SIZE_NOTES_BY_SLUG[slug]
  if (SIZE_CHARTS_BY_SLUG[slug]) return SIZE_CHARTS_BY_SLUG[slug]
  if (category === 'Hoodies') return SS4500
  return DEFAULT_CHART
}

export function isSizeNote(chart: SizeChart | SizeNote): chart is SizeNote {
  return 'noteKey' in chart
}
