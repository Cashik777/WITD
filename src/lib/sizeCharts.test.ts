import { describe, expect, it } from 'vitest'
import en from '@/i18n/locales/en.json'
import CATALOG from './fixtures/catalog.json'
import { BLANK_KEYS, blankOf } from './garmentSpecs'
import { ALL_CHARTS, chartProblems, formatInches, sizeChartFor, type SizeChart } from './sizeCharts'

// What the shop sells, taken from the live catalog on 2026-12-30.
const sold = Object.entries(CATALOG).map(([slug, p]) => ({ slug, tags: [] as string[], sizes: p.sizes }))

describe('size charts', () => {
  it('has a sound chart for every blank', () => {
    expect(Object.keys(ALL_CHARTS).sort()).toEqual([...BLANK_KEYS].sort())
    for (const [key, chart] of Object.entries(ALL_CHARTS)) expect(chartProblems(chart), key).toEqual([])
  })

  it('knows the numbers of every size of every piece on sale', () => {
    for (const product of sold) {
      const chart = sizeChartFor(product)
      expect(chart, product.slug).not.toBeNull()
      expect(chart!.missing, product.slug).toEqual([])
      expect(chart!.sizes, product.slug).toEqual(product.sizes)
    }
  })

  it('catches the mistakes the supplier has made before', () => {
    const chest = (values: SizeChart['body']): SizeChart => ({ garmentType: 'hoodie', sizes: ['M', 'L', 'XL'], body: values })
    // STSU278: M and L the same, then a hole before 2XL.
    expect(chartProblems(chest({ chest: [[33, 36], [33, 36], [44, 46]] }))).toHaveLength(2)
    expect(chartProblems(chest({ chest: [[33, 38], [36, 40], [41, 44]] }))[0]).toContain('overlap')
    // IND4000: a flat width sold as a chest measurement.
    expect(chartProblems(chest({ chest: [20.5, 21, 23] }))[0]).toContain('flat width')
    expect(chartProblems(chest({ chest: [[33, 36]] }))[0]).toContain('1 numbers for 3 sizes')
  })

  it('says nothing about fit that the page would contradict', () => {
    for (const { slug } of sold) {
      const fit = sizeChartFor({ slug, tags: [], sizes: ['M'] })?.fit
      if (fit === 'european') expect(en.sizeGuide.fit[fit]).not.toMatch(/true to size/i)
    }
    expect(sizeChartFor({ slug: 'ancient-dream', tags: [], sizes: ['M'] })).toMatchObject({ fit: 'oversizedMeasured', body: { chest: expect.any(Array) } })
  })

  it('shows no numbers for a piece whose blank nobody has named, and takes a tag', () => {
    expect(sizeChartFor({ slug: 'brand-new', tags: [], sizes: ['M'] })).toBeNull()
    expect(blankOf({ slug: 'brand-new', tags: ['blank:SS4500'] })).toBe('ss4500')
    expect(sizeChartFor({ slug: 'brand-new', tags: ['blank:ss4500'], sizes: ['M', '5XL'] })).toMatchObject({ sizes: ['M'], missing: ['5XL'] })
  })

  it('converts inches to whole centimeters', () => {
    expect([formatInches([34, 37], 'cm'), formatInches(25.5, 'cm'), formatInches(25.5, 'in')]).toEqual(['86–94', '65', '25.5'])
  })
})
