import { photoCut } from './photoCut'
import PHOTO_CUTS from '@/data/photoCuts.json'
import { describe, expect, it } from 'vitest'
import type { Product } from '@/types/product'
import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import de from '@/i18n/locales/de.json'
import es from '@/i18n/locales/es.json'
import { buildCatalogUrl, parseCatalogUrl } from './catalogUrl'
import { COLOR_FAMILIES, colorFamilies } from './colorFamilies'
import { applyFilters, applySort, emptyFilters, filterOptions } from './filters'
import { compositionFor, decorations, garmentSpec } from './garmentSpecs'
import { FALLBACK_MERCHANDISING, applyMerchandising, isWithinNewWindow, newDropProducts } from './merchandising'
import { QUIZ, WEAR, quizShelves, scoreQuiz, scoreWear } from './quiz'
import { productFractal } from './fractal'
import { cartSuggestions } from './recommendations'
import { cardPhotos, galleryPhotos, sameShot, type PhotoView } from './productPhotos'
import WORN from '@/data/wornPhotos.json'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { THEMES, productThemes, productsForTheme } from './themes'

function product(slug: string, over: Partial<Product> = {}): Product {
  return {
    id: slug, slug, name: slug, description: '', price: 50, priceUSD: null, priceEUR: null, currency: 'CAD',
    category: 'T-Shirts', collection: 'First Drop', images: ['/a', '/b'], imagesByColor: {}, colors: ['Black'],
    sizes: ['S', 'M'], availableSizes: ['S', 'M'], materials: '', fit: '', careInstructions: '', sku: '', tags: [],
    featured: false, new: true, bestseller: true, availability: 'in_stock', visibility: 'public',
    createdAt: '2026-10-01T00:00:00Z', fulfillmentProvider: 'printful', providerProductId: null,
    providerVariantMappings: { 'Black-S': 1, 'Black-M': 1 },
    ...over,
  }
}

const tee = product('no-limits', { price: 42, colors: ['Black', 'Navy'], providerVariantMappings: { 'Black-S': 1, 'Navy-M': 1 } })
const hoodie = product('fearless-heart', { category: 'Hoodies', price: 160, createdAt: '2026-12-20T00:00:00Z' })
const catalog = [tee, hoodie]

describe('filters', () => {
  it('matches a color and size only when that combination exists', () => {
    const pick = (color: string, size: string) => applyFilters([tee], { ...emptyFilters, color: [color], size: [size] }).length
    expect(pick('black', 'S')).toBe(1)
    expect(pick('blue', 'M')).toBe(1)
    expect(pick('black', 'M')).toBe(0)
  })

  it('combines groups, and keeps the other options of the same group countable', () => {
    const filters = { ...emptyFilters, category: ['Hoodies'] }
    expect(applyFilters(catalog, filters)).toEqual([hoodie])
    expect(filterOptions(catalog, filters, 'category')).toEqual(
      expect.arrayContaining([{ value: 'T-Shirts', count: 1 }, { value: 'Hoodies', count: 1 }])
    )
    expect(filterOptions(catalog, filters, 'price').find((o) => o.value === '0-50')?.count).toBe(0)
  })

  it('sorts by price and date without touching the original order', () => {
    expect(applySort(catalog, 'price-desc')[0]).toBe(hoodie)
    expect(applySort(catalog, 'newest')[0]).toBe(hoodie)
    expect(catalog[0]).toBe(tee)
  })
})

describe('catalog address', () => {
  const known = { category: ['T-Shirts', 'Hoodies'], collection: ['First Drop'], theme: THEMES, color: COLOR_FAMILIES }

  it('survives a round trip', () => {
    const state = parseCatalogUrl(new URLSearchParams('color=black,blue&size=M&meaning=freedom&sort=price-asc&page=2'), known)
    expect(state.filters.color).toEqual(['black', 'blue'])
    const url = buildCatalogUrl(state, '/shop', new URLSearchParams())
    expect(parseCatalogUrl(new URLSearchParams(url.split('?')[1]), known)).toEqual(state)
  })

  it('repairs a bad sort or page, and shows nothing (not everything) for an unknown color', () => {
    const state = parseCatalogUrl(new URLSearchParams('color=ultraviolet&sort=evil&page=-4'), known)
    expect(state).toMatchObject({ sort: 'featured', page: 1 })
    expect(applyFilters(catalog, state.filters)).toEqual([])
  })
})

describe('color families', () => {
  it('groups supplier names and never leaves one without a family', () => {
    expect(colorFamilies('G. Dyed Misty Grey')).toEqual(['grey'])
    expect(colorFamilies('Navy Blazer')).toEqual(['blue'])
    expect(colorFamilies('Some Future Shade').length).toBeGreaterThan(0)
  })
})

describe('labels', () => {
  const now = Date.parse('2026-12-28T00:00:00Z')

  it('calls a piece new for 30 days after it was added, whatever its old flag says', () => {
    const [oldTee, newHoodie] = applyMerchandising(catalog, FALLBACK_MERCHANDISING, now).sort((a) => (a.slug === tee.slug ? -1 : 1))
    expect([oldTee.new, newHoodie.new]).toEqual([false, true])
    expect(isWithinNewWindow(undefined, 30, now)).toBe(false)
  })

  it('calls nothing a bestseller unless the store named it', () => {
    expect(applyMerchandising(catalog, FALLBACK_MERCHANDISING, now).some((p) => p.bestseller)).toBe(false)
    const named = applyMerchandising(catalog, { ...FALLBACK_MERCHANDISING, bestsellers: [tee.slug] }, now)
    expect(named.filter((p) => p.bestseller).map((p) => p.slug)).toEqual([tee.slug])
  })

  it('uses the pieces chosen for New Drop', () => {
    expect(newDropProducts(catalog, { ...FALLBACK_MERCHANDISING, newDrop: [tee.slug] }, 4)[0].slug).toBe(tee.slug)
  })
})

describe('specs', () => {
  it('states the fabric per color, and nothing for an unknown garment', () => {
    const spec = garmentSpec(product('witd-hoodie'))!
    expect(compositionFor(spec, 'Grey Heather')).not.toEqual(compositionFor(spec, 'Black'))
    expect(garmentSpec(product('brand-new-thing'))).toBeNull()
    expect(decorations(product('brand-new-thing'))).toEqual([])
  })
})

describe('themes and quiz', () => {
  it('lets a tag override the built-in theme', () => {
    expect(productThemes(tee)).toEqual(['freedom', 'illusion'])
    expect(productThemes(product('no-limits', { tags: ['theme:time'] }))).toEqual(['time'])
  })

  it('can reach every theme and every kind of garment', () => {
    const reached = new Set<string>()
    const worn = new Set<string>()
    const walk = (answers: string[]) => {
      if (answers.length === QUIZ.length) {
        worn.add(scoreWear(answers))
        return void reached.add(scoreQuiz(answers))
      }
      for (const a of QUIZ[answers.length].answers) walk([...answers, a.id])
    }
    walk([])
    expect([...reached].sort()).toEqual([...THEMES].sort())
    expect([...worn].sort()).toEqual([...WEAR].sort())
  })

  it('leads with the garment the answers point to, even when the idea is not on it', () => {
    const freeHoodie = product('unbound', { category: 'Hoodies' })
    const cap = product('cuffed-beanie', { category: 'Accessories' })
    const all = [tee, freeHoodie, hoodie, cap]
    expect(quizShelves(all, 'freedom', 'hoodies')).toEqual({ first: [freeHoodie], more: [tee] })
    // No cap is about freedom, so it is every cap, then the idea.
    expect(quizShelves(all, 'freedom', 'accessories')).toEqual({ first: [cap], more: [tee, freeHoodie] })
    expect(quizShelves([tee], 'freedom', 'sweatpants')).toEqual({ first: [tee], more: [] })
  })

  it('never suggests something sold out', () => {
    const soldOut = product('unbound', { availability: 'sold_out' })
    expect(quizShelves([soldOut, tee], 'freedom')).toEqual({ first: [tee], more: [] })
    expect(productsForTheme([soldOut, tee], 'freedom')).toHaveLength(2)
  })
})

describe('product photos', () => {
  it('opens on the side with the artwork and ends with the photos on a model', () => {
    const views = (color: string) => galleryPhotos(product('witd-hoodie', { leadsWithBack: true }), color).map((p) => p.view)
    expect(views('Grey Heather')).toEqual(['back', 'front', 'worn', 'worn', 'wornBack'])
  })

  it('borrows the photos on a model from the closest color, and says which', () => {
    const colors = ['Black', 'Asphalt', 'Natural', 'White']
    const photos = galleryPhotos(product('fool-me-if-you-can-tee', { colors }), 'Natural')
    expect(photos.slice(-1)[0]).toMatchObject({ base: '/products/fool-me-if-you-can-tee/white-worn-3', otherColor: 'White' })
    expect(galleryPhotos(product('fool-me-if-you-can-tee', { colors }), 'Black').some((p) => p.otherColor)).toBe(false)
  })

  it('stays on the same shot when the color changes', () => {
    const shots = (...views: PhotoView[]) => views.map((view, i) => ({ base: String(i), view }))
    const black = shots('back', 'front', 'worn', 'worn', 'wornBack')
    expect(black.map((_, i) => sameShot(black, i, shots('back', 'front', 'worn', 'worn', 'wornBack')))).toEqual([0, 1, 2, 3, 4])
    expect(sameShot(black, 4, shots('front', 'wornBack', 'worn'))).toBe(1)
    // Nothing like it: the first photo.
    expect(sameShot(black, 3, shots('back', 'front', 'closeup'))).toBe(0)
  })

  it('shows a person before the close-ups', () => {
    const views = (slug: string, color: string) => galleryPhotos(product(slug, { colors: [color] }), color).map((p) => p.view)
    expect(views('ancient-dream', 'Black').slice(-4)).toEqual(['worn', 'wornBack', 'closeup', 'closeup'])
    expect(views('sunwashed-trucker-cap', 'Bay/Tan').slice(-2)).toEqual(['worn', 'closeup'])
    expect(views('time-machine', 'Black Camo').slice(-2)).toEqual(['wornBack', 'worn'])
  })

  it('has the photos ready that a phone asks for, so nobody waits for one to be made', () => {
    const bases = Object.entries(WORN).flatMap(([slug, colors]) =>
      Object.entries(colors).flatMap(([color, shots]) => shots.map(({ n, view }) => `${slug}/${color}-${view === 'closeup' ? 'closeup' : 'worn'}-${n}`))
    )
    expect(bases.filter((base) => !existsSync(`public/photo/products/${base}-900.webp`))).toEqual([])
  })

  it('never asks a phone for the largest photo, which is slow to come', () => {
    const files = ['pages/NewDrop.tsx', 'components/HomeSections.tsx', 'components/ProductGallery.tsx']
    const lines = files.flatMap((file) => readFileSync(`src/${file}`, 'utf8').match(/\(min-width[^'"]*(?:92|100)vw/g) ?? [])
    expect(lines).toHaveLength(4)
    expect(lines.filter((line) => !line.includes('(min-resolution: 2.5dppx) 66vw'))).toEqual([])
  })

  it('announces the same photo from the server as the gallery then asks for', () => {
    const line = (file: string) => /'(\(min-width: 768px\)[^']*100vw)'/.exec(readFileSync(file, 'utf8'))?.[1]
    expect(line('server/src/lib/ssrRouteHandler.ts')).toBe(line('src/components/ProductGallery.tsx'))
  })

  it('shows two photos on a card', () => {
    expect(cardPhotos(product('witd-hoodie'), 'Black')).toHaveLength(2)
  })

  it('has a file behind every listed photo', () => {
    for (const [slug, colors] of Object.entries(WORN))
      for (const [color, shots] of Object.entries(colors))
        for (const { n, view } of shots) {
          const file = `public/products/${slug}/${color}-${view === 'closeup' ? 'closeup' : 'worn'}-${n}`
          // One large WebP is enough: the server makes the sizes in between.
          const large = existsSync(`${file}.webp`) || ['400x500', '600x750', '1400x1750'].every((size) => existsSync(`${file}-${size}.jpg`))
          expect(large && existsSync(`${file}-96x120.jpg`), file).toBe(true)
        }
  })
})

describe('cart suggestions', () => {
  it('never offers what is already in the cart', () => {
    expect(cartSuggestions(catalog, [tee], 2)).not.toContain(tee)
  })
})

describe('translations', () => {
  const flat = (o: object, prefix = ''): Record<string, string> =>
    Object.entries(o).reduce(
      (all, [k, v]) => ({ ...all, ...(typeof v === 'string' ? { [prefix + k]: v } : flat(v, `${prefix}${k}.`)) }),
      {}
    )
  const vars = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort()
  const english = flat(en)

  it.each([['fr', fr], ['de', de], ['es', es]])('%s has every text, with the same placeholders', (_name, file) => {
    const other = flat(file)
    expect(Object.keys(other).sort()).toEqual(Object.keys(english).sort())
    for (const [key, text] of Object.entries(english)) expect([key, vars(other[key])]).toEqual([key, vars(text)])
  })

  it('has a name and texts for every theme and quiz answer', () => {
    for (const id of THEMES) expect(english[`themes.${id}.result`]).toBeTruthy()
    for (const q of QUIZ) for (const a of q.answers) expect(english[`quiz.questions.${q.id}.${a.id}`]).toBeTruthy()
    for (const w of WEAR) expect(english[`quiz.wear.${w}.why`]).toBeTruthy()
  })
})

describe('productFractal', () => {
  const art = (slug: string) => productFractal(product(slug))['--art']

  it('gives every piece a drawing of its own, and always the same one', () => {
    const slugs = readdirSync('public/products')
    expect(new Set(slugs.map(art)).size).toBe(slugs.length)
    expect(art('time-machine')).toBe(art('time-machine'))
  })

  it('never runs out: new pieces get drawings nobody has yet', () => {
    const slugs = Array.from({ length: 500 }, (_, i) => `new-piece-${i}`)
    expect(new Set(slugs.map(art)).size).toBe(slugs.length)
  })

  it('stays light enough to look at', () => {
    for (const theme of THEMES) {
      for (let i = 0; i < 60; i++) {
        const drawing = productFractal(product(`light-${i}`, { tags: [`theme:${theme}`] }))['--art']
        const shapes = [...drawing.matchAll(/ d='([^']*)'/g)].map((m) => m[1]).join('').split('M').length - 1
        expect(shapes, `${theme} ${i}`).toBeLessThanOrEqual(32)
      }
    }
  })

  it('draws something for every theme, without a broken number in it', () => {
    for (const theme of THEMES) {
      const drawing = productFractal(product(`any-${theme}`, { tags: [`theme:${theme}`] }))['--art']
      expect(drawing.length, theme).toBeGreaterThan(400)
      expect(drawing, theme).not.toMatch(/NaN|Infinity|undefined/)
    }
  })
})

describe('photoCut', () => {
  it('puts a black garment on the backdrop, with its outline', () => {
    const cut = photoCut('/products/witd-hoodie/black-front')
    expect(cut.tile).toBe('backdrop')
    expect(cut.style).toEqual({ '--cut': 'url(/assets/cuts/ind4000-0.webp)' })
  })

  it('takes the outline an uploaded photo brings along', () => {
    const base = 'https://photos.example/uploads/15252778-ee02-45ae-a8b9-665daa4e7f9d'
    expect(photoCut(`${base}-cut`)).toEqual({
      tile: 'backdrop',
      style: { '--cut': 'url(/api/outline/15252778-ee02-45ae-a8b9-665daa4e7f9d.webp)' },
    })
    expect(photoCut(base)).toEqual({ tile: 'bg-ink' })
  })

  it('leaves a photo it does not know exactly as it is', () => {
    expect(photoCut('/products/witd-hoodie/uploaded-today')).toEqual({ tile: 'bg-ink' })
    expect(photoCut(undefined)).toEqual({ tile: 'bg-ink' })
  })

  it('has a file for every outline, or those garments would be invisible', () => {
    for (const group of Object.keys(PHOTO_CUTS)) {
      expect(existsSync(`public/assets/cuts/${group}.webp`), group).toBe(true)
    }
  })
})
