import { describe, expect, it } from 'vitest'
import { DEFAULT_MERCHANDISING, normalizeMerchandising, publicMerchandising, withFeaturedColor } from './merchandising.js'

const drop = { slug: 'the-awakening', number: '001', title: 'The Awakening', date: '2027-02-01', manifesto: { en: 'Wake.' }, products: ['a'], themes: [], photos: [], published: true }

describe('storefront settings', () => {
  it('keeps the defaults for whatever an older saved version does not mention', () => {
    const m = normalizeMerchandising({ heroSlug: 'unbound' })
    expect(m.heroSlug).toBe('unbound')
    expect(m.featuredColors).toEqual(DEFAULT_MERCHANDISING.featuredColors)
    expect(m.drops).toEqual(DEFAULT_MERCHANDISING.drops)
    expect(m.origin).toEqual(DEFAULT_MERCHANDISING.origin)
    expect(m.community).toBe('waitlist')
  })

  it('lets a color choice be taken back', () => {
    expect(normalizeMerchandising({ featuredColors: {} }).featuredColors).toEqual({})
  })

  it('lets the first drop and the brand story be taken down', () => {
    const m = normalizeMerchandising({ drops: [], origin: {} })
    expect([m.drops, m.origin]).toEqual([[], {}])
  })

  it('ships a drop and a story that pass their own checks, in every language', () => {
    const { drops, origin } = DEFAULT_MERCHANDISING
    const saved = JSON.parse(JSON.stringify({ drops, origin }))
    expect(normalizeMerchandising(saved)).toMatchObject({ drops, origin })
    for (const text of [origin, drops[0].manifesto]) expect(Object.keys(text)).toEqual(['en', 'fr', 'de', 'es'])
    expect(drops[0].date).toBe('')
  })

  it('survives being saved and read again unchanged', () => {
    const once = normalizeMerchandising({ drops: [drop], labels: { a: 'signature' }, gallery: [{ photo: '/products/a/worn-1', name: 'M.', product: 'a' }], origin: { en: 'Here.' } })
    expect(normalizeMerchandising(JSON.parse(JSON.stringify(once)))).toEqual(once)
    expect(once.drops).toHaveLength(1)
    expect(once.gallery).toHaveLength(1)
  })

  it('drops what it does not understand', () => {
    const m = normalizeMerchandising({
      drops: [drop, drop, { slug: 'x', title: '' }, 'no', { ...drop, slug: '../admin' }],
      labels: { a: 'best_ever', 'B!': 'signature' },
      community: 'open',
      gallery: [{ photo: 'https://elsewhere.example/x' }, { photo: 'javascript:alert(1)' }],
    })
    expect(m.drops.map((d) => d.slug)).toEqual(['the-awakening'])
    expect(m.labels).toEqual({})
    expect(m.community).toBe('waitlist')
    expect(m.gallery).toEqual([])
  })

  it('takes added views and videos only from our own storage', () => {
    const base = 'https://pub-1.r2.dev/uploads/15252778-ee02-45ae-a8b9-660000000001'
    const m = normalizeMerchandising({
      media: [
        { product: 'a', kind: 'fabric', url: base },
        { product: 'a', kind: 'video', url: `${base}.mp4` },
        { product: 'a', kind: 'video', url: base },
        { product: 'a', kind: 'fabric', url: `${base}.mp4` },
        { product: 'a', kind: 'video', url: 'https://elsewhere.example/uploads/x.mp4' },
        { product: 'a', kind: 'poster', url: base },
      ],
      communityAccess: { days: -3, endsWithRefund: 'yes' },
    })
    expect(m.media.map((x) => x.kind)).toEqual(['fabric', 'video'])
    expect(m.communityAccess).toEqual({ days: 0, endsWithRefund: false })
  })

  it('never sends an unpublished drop to shoppers', () => {
    const m = normalizeMerchandising({ drops: [drop, { ...drop, slug: 'secret-plan', published: false }] })
    expect(JSON.stringify(publicMerchandising(m))).not.toContain('secret-plan')
    expect(publicMerchandising(m).drops).toHaveLength(1)
  })

  it('puts the chosen color first and never adds or loses one', () => {
    const product = { slug: 'a', colors: ['Black', 'White', 'Bone'] }
    expect(withFeaturedColor(product, { featuredColors: { a: 'Bone' } }).colors).toEqual(['Bone', 'Black', 'White'])
    expect(withFeaturedColor(product, { featuredColors: { a: 'Gone' } }).colors).toEqual(product.colors)
    expect(withFeaturedColor(product, {}).colors).toEqual(product.colors)
  })
})
