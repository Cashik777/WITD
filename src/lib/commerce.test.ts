import { describe, expect, it } from 'vitest'
import type { Product } from '@/types/product'
import { RETURN_DAYS, SHIPPING_POLICY, SHIPPING_RULES, SHIPS_TO, shippingFor, storefrontPath } from '../../server/src/lib/shipping'
import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import de from '@/i18n/locales/de.json'
import es from '@/i18n/locales/es.json'
import { localizePath } from './locale'
import { cartSuggestions } from './recommendations'
import { CONTACT_EMAIL, amountToFreeShipping, calculateShipping, shippingPolicy, socialLinks, store } from './store'
import page from '../../index.html?raw'
import { photoSrcSet, productImage } from './productImage'
import { CONTACT_EMAIL as SERVER_CONTACT } from '../../server/src/lib/contact'
import { photoFile } from '../../server/src/lib/photoFile'

const locales = { en, fr, de, es }

describe('shipping', () => {
  it('is worked out the same way by the page and by the server', () => {
    expect(shippingPolicy()).toEqual({ shippingFlatRate: SHIPPING_POLICY.flatRate, freeShippingThreshold: SHIPPING_POLICY.freeThreshold })
    for (const amount of [42, 149.99, 150, 150.01, 400]) expect(calculateShipping(amount), String(amount)).toBe(shippingFor(amount))
  })

  it('goes to the same 34 countries as before, each named once, and search engines get the page\'s own return window', () => {
    expect(new Set(SHIPS_TO).size).toBe(34)
    expect(SHIPS_TO).toHaveLength(34)
    expect(RETURN_DAYS).toBe(store.returnWindowDays)
  })

  it('is free from exactly the threshold on', () => {
    expect([149.99, 150, 150.01].map(calculateShipping)).toEqual([30, 0, 0])
    expect(amountToFreeShipping(150)).toBe(0)
    expect(amountToFreeShipping(149.99)).toBeCloseTo(0.01)
  })

  it('has no special prices until the owner approves some', () => {
    expect(SHIPPING_RULES).toEqual({ regions: [], products: {} })
    expect(shippingFor(100, { country: 'US', productIds: ['a'] })).toBe(30)
  })

  it('can differ by country and by piece', () => {
    const rules = { regions: [{ countries: ['DE', 'FR'], flatRate: 20, freeThreshold: 200 }], products: { heavy: { extra: 5 } } }
    expect(shippingFor(160, { country: 'DE' }, rules)).toBe(20)
    expect(shippingFor(200, { country: 'DE', productIds: ['heavy'] }, rules)).toBe(0)
    expect(shippingFor(100, { country: 'CA', productIds: ['heavy', 'x'] }, rules)).toBe(35)
  })

  it('is never described as starting above the threshold', () => {
    for (const [locale, all] of Object.entries(locales)) {
      const text = JSON.stringify(all)
      expect(text, locale).not.toMatch(/(over|plus de|über|superiores a) \{\{(amount|cadFree|threshold)\}\}/i)
    }
  })
})

describe('returns', () => {
  // Who pays the return postage has not been decided.
  it('are not called free in any language', () => {
    for (const [locale, all] of Object.entries(locales))
      expect(JSON.stringify(all), locale).not.toMatch(/free (\{\{days\}\}-day )?returns|retours gratuits|kostenlose rückgabe|devoluciones gratis/i)
  })
})

describe('coming back from the payment page', () => {
  it('keeps the language', () => {
    for (const locale of ['en', 'fr', 'de', 'es'] as const) expect(storefrontPath('/cart', locale)).toBe(localizePath('/cart', locale))
  })
})

describe('suggestions that reach free shipping', () => {
  const piece = (id: string, category: string, price: number) =>
    ({ id, slug: id, category, price, tags: [], availability: 'in_stock', availableSizes: ['M'] }) as unknown as Product
  const hoodie = piece('hoodie', 'Hoodies', 110)
  const all = [hoodie, piece('tee', 'T-Shirts', 58), piece('pants', 'Sweatpants', 139), piece('beanie', 'Accessories', 45), piece('cap', 'Accessories', 42)]

  it('lead with the cheapest piece that closes the gap', () => {
    expect(cartSuggestions(all, [hoodie], 2, 40).map((p) => p.id)).toEqual(['cap', 'tee'])
    expect(cartSuggestions(all, [hoodie], 1, 50).map((p) => p.id)).toEqual(['tee'])
  })

  it('leave the usual order alone once shipping is free', () => {
    expect(cartSuggestions(all, [hoodie], 2, 0).map((p) => p.id)).toEqual(['tee', 'pants'])
  })
})

describe('what the page and the server both have to know', () => {
  it('is the same address for a photo, or a phone would load it twice', () => {
    const id = '15252778-ee02-45ae-a8b9-660000000001'
    const bases = ['/products/we-are-one-tee/black-front', `https://pub-1.r2.dev/uploads/${id}-cut`, 'https://elsewhere.example/uploads/a', '/p/a']
    for (const base of bases) {
      for (const [w, h] of [[96, 120], [200, 240], [400, 500], [600, 750], [900, 1125], [1400, 1750]]) expect(productImage(base, w, h)).toBe(photoFile(base, `${w}x${h}`))
    }
    expect(productImage(bases[0], 600, 750)).toBe('/api/photo/products/we-are-one-tee/black-front-600x750.webp')
    expect(productImage(bases[1], 600, 750)).toBe(`/api/photo/uploads/${id}-cut-600x750.webp`)
    expect(productImage(bases[0], 96, 120)).toMatch(/\.jpg$/)
    expect(productImage(bases[1], 96, 120)).toMatch(/^\/api\/photo\/.*\.webp$/)
    expect(photoSrcSet(bases[0], 600, 900)).toBe('/api/photo/products/we-are-one-tee/black-front-600x750.webp 600w, /api/photo/products/we-are-one-tee/black-front-900x1125.webp 900w')
  })

  it('is one contact address', () => {
    expect(SERVER_CONTACT).toBe(CONTACT_EMAIL)
  })
})

describe('social links', () => {
  it('are the same in the footer and in what search engines are told', () => {
    const sameAs = JSON.parse(`[${/"sameAs": \[([^\]]*)\]/.exec(page)?.[1]}]`)
    expect([...sameAs].sort()).toEqual(socialLinks.map((s) => s.href).sort())
  })
})
