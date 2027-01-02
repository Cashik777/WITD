import { describe, expect, it } from 'vitest'
import type { Product } from '@/types/product'
import { productTitle } from '../../server/src/lib/seo'
import { DEFAULT_MERCHANDISING } from '../../server/src/lib/merchandising'
import en from '@/i18n/locales/en.json'
import CATALOG from './fixtures/catalog.json'
import WORN from '@/data/wornPhotos.json'
import { slugify } from '@/lib/catalogUrl'
import { weightClass } from './collections'
import { emptyFilters, applyFilters } from './filters'
import { garmentSpec } from './garmentSpecs'
import { FALLBACK_MERCHANDISING, applyMerchandising } from './merchandising'
import { searchProducts } from './search'
import { productTitleKey } from './seoTitle'
import { relatedThemes } from './themes'

const settings = { ...FALLBACK_MERCHANDISING, ...DEFAULT_MERCHANDISING }
// Tags and texts are left out of the fixture; ideas come from the product's name.
const catalog = Object.entries(CATALOG).map(
  ([slug, p]) => ({ slug, tags: [], description: '', collection: '', availability: 'in_stock', ...p }) as unknown as Product
)
const products = applyMerchandising(catalog, settings)
const names = (list: Product[]) => list.map((p) => p.name)

describe('search', () => {
  const find = (q: string, ...rest: [('en' | 'fr' | 'de' | 'es')?, Record<string, string>?]) => searchProducts(products, q, ...rest)

  it('finds a piece by the line printed on it', () => {
    expect(find("if you're not ready to fall")[0].slug).toBe('unbound')
    expect(find('How can you fly?')[0].slug).toBe('unbound')
    expect(find('wake up')[0].slug).toBe('elastic-reality')
    expect(find('the back burner')[0].slug).toBe('live-this-life-tee')
    expect(find('the only limits', 'fr').map((p) => p.slug)).toContain('no-limits')
  })

  it('puts the piece with that name first', () => {
    for (const p of products) expect(find(p.name)[0]?.name, p.name).toBe(p.name)
  })
  it('understands other words for the same garment', () => {
    const hoodies = names(find('hoodies'))
    expect(hoodies.length).toBeGreaterThan(5)
    for (const word of ['hoodie', 'hoody', 'sweatshirt']) expect(names(find(word)), word).toEqual(names(find('hoodie')))
    expect(names(find('sudadera', 'es'))).toEqual(names(find('hoodie', 'es')))
    expect(names(find('t shirt'))).toEqual(names(find('tee')))
  })
  it('needs every word to fit', () => {
    const found = find('black hoodie')
    expect(found.length).toBeGreaterThan(0)
    expect(found.every((p) => p.category === 'Hoodies' && p.colors.some((c) => /black|noir|ink/i.test(c)))).toBe(true)
  })
  it('finds ideas by their name in the shopper’s language', () => {
    expect(names(find('liberte', 'fr', { freedom: 'Liberté' })).length).toBeGreaterThan(0)
  })
  it('says so when there is nothing', () => {
    expect(find('umbrella')).toEqual([])
    expect(find('   ')).toEqual([])
  })
})

describe('fabric weight', () => {
  it('means something different for a T-shirt and a hoodie', () => {
    const classes = new Map(products.map((p) => [p.slug, [p.category, garmentSpec(p)?.gsm, weightClass(p)] as const]))
    expect(classes.get('ancient-dream')).toEqual(['Hoodies', 500, 'ultra-heavyweight'])
    for (const [slug, [category, gsm, weight]] of classes) {
      if (!gsm) expect(weight, slug).toBeNull()
      if (category === 'T-Shirts' && gsm && gsm > 200) expect(weight, slug).toMatch(/heavyweight/)
    }
  })
  it('is not claimed for the two pieces whose weight nobody publishes', () => {
    for (const slug of ['distressed-dad-hat', 'cuffed-beanie']) expect(garmentSpec({ slug, tags: [] })?.gsm, slug).toBeUndefined()
    expect(garmentSpec({ slug: 'everyday-sweatpants', tags: [] })?.gsm).toBe(288)
  })
  it('can be filtered by', () => {
    const heavy = applyFilters(products, { ...emptyFilters, weight: ['heavyweight'] })
    expect(heavy.length).toBeGreaterThan(0)
    expect(heavy.every((p) => weightClass(p) === 'heavyweight')).toBe(true)
  })
})

describe('chosen colors', () => {
  it('exist, and leave every piece with exactly the colors it had', () => {
    const before = new Map(catalog.map((p) => [p.slug, p.colors]))
    for (const [slug, color] of Object.entries(settings.featuredColors)) expect(before.get(slug), slug).toContain(color)
    for (const p of products) expect([...p.colors].sort()).toEqual([...before.get(p.slug)!].sort())
  })
})

describe('page titles', () => {
  it('are the same in the browser and in the page the server sends', () => {
    for (const p of products) {
      const gsm = garmentSpec(p)?.gsm
      const pattern = en.meta.product[productTitleKey(p, gsm) as keyof typeof en.meta.product]
      expect(productTitle(p, p.name, gsm, en.meta.product)).toBe(pattern.replace('{{name}}', p.name).replace('{{gsm}}', String(gsm)))
    }
  })
})

describe('related ideas', () => {
  it('never include the idea itself', () => {
    expect(relatedThemes(products, 'freedom')).not.toContain('freedom')
    expect(relatedThemes(products, 'freedom').length).toBeGreaterThan(0)
  })
})

describe('photos on a model', () => {
  it('exist in every color sold, so nobody is shown wearing another one', () => {
    const own = WORN as Record<string, Record<string, { view: string }[]>>
    const without = Object.entries(CATALOG).flatMap(([slug, { colors }]) => colors.filter((c) => !own[slug]?.[slugify(c)]?.some(({ view }) => view !== 'closeup')).map((c) => `${slug} ${c}`))
    expect(without).toEqual([])
  })
})
