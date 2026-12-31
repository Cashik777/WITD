import type { Product } from '@/types/product'
import { blankOf } from './garmentSpecs'

// Measurements of every blank this shop prints on, copied from the supplier's
// own size tables (Printful GET /products/{id}/sizes, checked 2026-12-30), in
// inches; centimeters are worked out when shown. Never estimate one: leave it
// out instead. sizeCharts.test.ts checks every chart for the mistakes this
// file has had before.
//
// Two kinds of numbers, never mixed in one table:
// - `body`: around the person, measured with a tape;
// - `garment`: the piece itself, laid flat. A width is HALF the way round. The
//   supplier has published such a width under the name "Chest" or "Waist" more
//   than once (IND4000, 1469), so compare a new number with the others first.
export type BodyKey = 'chest' | 'waist' | 'head'
export type GarmentKey = 'width' | 'length' | 'sleeveNeck' | 'sleeveShoulder' | 'waistFlat' | 'inseam'
export type Inches = number | [number, number]
export type Garment = 'tee' | 'hoodie' | 'pants' | 'hat'

type Rows<K extends string> = Partial<Record<K, Inches[]>>

export interface SizeChart {
  garmentType: Garment
  sizes: string[]
  // One number per size, in the order of `sizes`.
  body?: Rows<BodyKey>
  garment?: Rows<GarmentKey>
  // Key under "sizeGuide.fit". It replaces the fit text stored on the product,
  // so the page and the size guide cannot say different things.
  fit?: 'unisex' | 'relaxed' | 'european' | 'oversized' | 'oversizedEuropean' | 'oversizedMeasured'
  // The supplier's body measurements contradict themselves, so the guide says
  // they are missing instead of showing them.
  bodyUnverified?: boolean
}

const CHARTS: Record<string, SizeChart> = {
  // Bella + Canvas 3001
  bc3001: {
    garmentType: 'tee',
    sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'],
    body: { chest: [[31, 34], [34, 37], [38, 41], [42, 45], [46, 49], [50, 53], [54, 57], [58, 61], [62, 65]] },
    garment: { width: [16.5, 18, 20, 22, 24, 26, 28, 30, 32], length: [27, 28, 29, 30, 31, 32, 33, 34, 35] },
    fit: 'unisex',
  },
  // Independent Trading Co. SS4500
  ss4500: {
    garmentType: 'hoodie',
    sizes: ['S', 'M', 'L', 'XL', '2XL'],
    body: { chest: [[34, 37], [38, 41], [42, 45], [46, 49], [50, 53]] },
    garment: { width: [20, 22, 24, 26, 27], length: [28, 29, 30, 31, 32], sleeveNeck: [34.5, 35.5, 36.5, 37.5, 38.5] },
    fit: 'unisex',
  },
  // Independent Trading Co. IND4000. The supplier's "Chest" for it is the flat
  // width under another name, so there are no body measurements.
  ind4000: {
    garmentType: 'hoodie',
    sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
    garment: {
      width: [21, 22, 23, 24.5, 26, 27.5, 28.5],
      length: [27.5, 28.5, 29.5, 30.5, 31.5, 32.5, 33.5],
      sleeveNeck: [34.5, 35.5, 36.5, 37.5, 38.5, 39.5, 40.5],
    },
    fit: 'relaxed',
  },
  // Stanley/Stella Sculpter, SASU057 in America and STSU278 in Europe. The
  // garment is the maker's own table for SASU057, the same as Printful's. The
  // body chest Printful gives for it contradicts itself (M and L the same, a
  // hole before 2XL), so it comes from the maker's unisex chart as published
  // by SanMar, GotApparel and Robert's Medical, all three alike.
  stsu278: {
    garmentType: 'hoodie',
    sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
    body: { chest: [[34, 35], [36, 37], [38, 40], [41, 43], [44, 47], [48, 51], [52, 55]] },
    garment: {
      width: [23.25, 24, 25.5, 27.25, 29.25, 31, 33],
      length: [23.5, 25.25, 26.5, 27.5, 28.75, 29.75, 30.75],
      sleeveShoulder: [20, 21.75, 22.5, 23.25, 23.5, 23.5, 23.5],
    },
    fit: 'oversizedMeasured',
  },
  // Stanley/Stella STSU282 Chaser Vintage
  stsu282: {
    garmentType: 'hoodie',
    sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
    body: { chest: [[35, 38], [39, 41], [42, 45], [46, 48], [49, 51], [52, 54]] },
    garment: {
      width: [22.5, 24, 25.5, 27.5, 29.5, 31.5],
      length: [26.75, 27.5, 28.25, 29.5, 30.5, 31.5],
      sleeveShoulder: [22.75, 23, 23.5, 23.75, 24, 24.25],
    },
    fit: 'european',
  },
  // Stanley/Stella SATU018 Freestyler
  satu018: {
    garmentType: 'tee',
    sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL'],
    body: { chest: [[35, 38], [39, 41], [42, 45], [46, 48], [49, 51], [52, 54]] },
    garment: {
      width: [20.5, 21.25, 22.75, 24.5, 26.5, 28.25],
      length: [28.25, 29.25, 30, 30.75, 32, 32.75],
      sleeveShoulder: [9.5, 9.75, 9.75, 10, 10.25, 10.5],
    },
    fit: 'unisex',
  },
  // AS Colour 5082. No body measurements published.
  as5082: {
    garmentType: 'tee',
    sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
    garment: {
      width: [18.5, 20, 21.5, 23.25, 24.75, 26.25, 28],
      length: [26.75, 27.75, 29, 30.5, 31.75, 33.25, 34],
      sleeveShoulder: [8.5, 9, 9.5, 9.5, 10.25, 10.8, 11],
    },
    fit: 'oversized',
  },
  // Stanley/Stella SATU020 Blaster 2.0
  satu020: {
    garmentType: 'tee',
    sizes: ['S', 'M', 'L', 'XL', '2XL'],
    body: { chest: [39, 43, 47, 51, 55] },
    garment: {
      width: [24.8, 26.38, 27.95, 29.92, 31.89],
      length: [28.74, 29.53, 30.31, 31.5, 32.48],
      sleeveShoulder: [9.45, 9.65, 9.84, 10.04, 10.24],
    },
    fit: 'oversizedEuropean',
  },
  // Cotton Heritage M7580
  m7580: {
    garmentType: 'pants',
    sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL'],
    body: { waist: [28, 30, 32, 34, 36, 38] },
    garment: { inseam: [28, 29, 30, 31, 32, 33] },
  },
  // Comfort Colors 1469. The supplier's "Waist" of 15 inches is the waistband
  // laid flat.
  cc1469: {
    garmentType: 'pants',
    sizes: ['S', 'M', 'L', 'XL', '2XL'],
    garment: { waistFlat: [15, 16, 17, 18, 19.5], inseam: [27.75, 28.25, 28.75, 29.25, 29.75] },
  },
  // Independent Trading Co. PRM50PTPD
  prm50: {
    garmentType: 'pants',
    sizes: ['S', 'M', 'L', 'XL', '2XL'],
    body: { waist: [[28, 31], [31, 33], [33, 35], [35, 38], [38, 42]] },
    garment: { inseam: [29.5, 30, 30, 30.5, 30.5] },
  },
  // Otto Cap 104-1018
  otto104: { garmentType: 'hat', sizes: ['One size'], body: { head: [[19, 22]] } },
  // Yupoong 1501KC
  yp1501: { garmentType: 'hat', sizes: ['One size'], body: { head: [[20.75, 23]] } },
  // Comfort Colors CCST0. One number in its description, no range.
  ccst0: { garmentType: 'hat', sizes: ['One size'], garment: {} },
}

export const ALL_CHARTS = CHARTS

export interface ProductSizeChart extends SizeChart {
  // Sizes this piece is sold in that the supplier's table has no numbers for.
  missing: string[]
}

// Only the sizes this piece is sold in, in the chart's order. Null when nobody
// has stated which blank the piece is printed on: the guide then says so
// rather than borrowing another garment's numbers.
export function sizeChartFor(product: Pick<Product, 'slug' | 'tags' | 'sizes'>): ProductSizeChart | null {
  const chart = CHARTS[blankOf(product) ?? '']
  if (!chart) return null
  const keep = chart.sizes.map((size, i) => [size, i] as const).filter(([size]) => product.sizes.includes(size))
  const pick = <K extends string>(rows?: Rows<K>): Rows<K> | undefined =>
    rows &&
    (Object.fromEntries(Object.entries(rows).map(([key, values]) => [key, keep.map(([, i]) => (values as Inches[])[i])])) as Rows<K>)
  return {
    ...chart,
    sizes: keep.map(([size]) => size),
    body: pick(chart.body),
    garment: pick(chart.garment),
    missing: product.sizes.filter((size) => !chart.sizes.includes(size)),
  }
}

export type Unit = 'in' | 'cm'

export function formatInches(value: Inches, unit: Unit): string {
  const show = (n: number) => (unit === 'in' ? String(Math.round(n * 100) / 100) : String(Math.round(n * 2.54)))
  return Array.isArray(value) ? `${show(value[0])}–${show(value[1])}` : show(value)
}

// What is wrong with a chart, in words. Used by the tests; run a new blank
// through it before trusting the supplier's table.
export function chartProblems(chart: SizeChart): string[] {
  const problems: string[] = []
  const low = (v: Inches) => (Array.isArray(v) ? v[0] : v)
  const high = (v: Inches) => (Array.isArray(v) ? v[1] : v)
  if (new Set(chart.sizes).size !== chart.sizes.length) problems.push('a size is listed twice')
  for (const [group, rows] of [['body', chart.body], ['garment', chart.garment]] as const) {
    for (const [key, values] of Object.entries(rows ?? {}) as [string, Inches[]][]) {
      const name = `${group} ${key}`
      if (values.length !== chart.sizes.length) {
        problems.push(`${name}: ${values.length} numbers for ${chart.sizes.length} sizes`)
        continue
      }
      values.forEach((value, i) => {
        if (low(value) > high(value)) problems.push(`${name}: ${chart.sizes[i]} runs backwards`)
        if (i === 0) return
        const before = values[i - 1]
        const [a, b] = [chart.sizes[i - 1], chart.sizes[i]]
        if (group === 'body') {
          if (low(value) === low(before) && high(value) === high(before)) problems.push(`${name}: ${a} and ${b} are the same`)
          else if (low(value) < high(before)) problems.push(`${name}: ${a} and ${b} overlap`)
          if (Array.isArray(value) && low(value) - high(before) > 2) problems.push(`${name}: nothing fits between ${a} and ${b}`)
        } else if (low(value) < low(before)) problems.push(`${name}: ${b} is smaller than ${a}`)
      })
      // No adult has a chest or waist this small: it is a flat half-width.
      if ((key === 'chest' || key === 'waist') && low(values[0]) < 24) problems.push(`${name}: looks like a flat width`)
      if (key === 'width' && low(values[0]) > 30) problems.push(`${name}: looks like the whole way round`)
    }
  }
  return problems
}
