import { describe, expect, it } from 'vitest'
import { mergeWishlists, normalizeWishlist } from './wishlist.js'
import { DEFAULT_MERCHANDISING, normalizeMerchandising } from './merchandising.js'

describe('wishlist', () => {
  it('drops junk and duplicates', () => {
    expect(
      normalizeWishlist([{ productId: 'a', color: 'Black' }, { productId: 'a' }, null, { productId: 5 }, { productId: 'b' }])
    ).toEqual([
      { productId: 'a', color: 'Black' },
      { productId: 'b', color: null },
    ])
    expect(normalizeWishlist('nope')).toEqual([])
  })

  it('merges a guest list into the account without losing either side', () => {
    const merged = mergeWishlists([{ productId: 'a', color: 'Black' }], [
      { productId: 'a', color: 'White' },
      { productId: 'b', color: null },
    ])
    expect(merged).toEqual([
      { productId: 'a', color: 'Black' },
      { productId: 'b', color: null },
    ])
  })
})

describe('merchandising settings', () => {
  it('falls back to the defaults for anything missing or malformed', () => {
    expect(normalizeMerchandising(null)).toEqual(DEFAULT_MERCHANDISING)
    const m = normalizeMerchandising({ featured: ['ok-slug', '<script>', 7, 'ok-slug'], newWindowDays: 'x', heroSlug: '' })
    expect(m.featured).toEqual(['ok-slug'])
    expect(m.newWindowDays).toBe(30)
    expect(m.heroSlug).toBe('ancient-dream')
  })

  it('keeps an intentionally emptied list empty', () => {
    expect(normalizeMerchandising({ featured: [] }).featured).toEqual([])
  })

  it('names no bestsellers until someone does so on purpose', () => {
    expect(DEFAULT_MERCHANDISING.bestsellers).toEqual([])
  })
})
