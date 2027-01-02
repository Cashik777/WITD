import { mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { describe, expect, it, vi, beforeAll } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { Product } from '../models/Product.js'
import { reviewRepository } from '../data/reviewsDb.js'
import { settingsRepository } from '../data/settingsDb.js'
import { MERCHANDISING_KEY } from '../routes/merchandising.js'
import { DEFAULT_MERCHANDISING } from './merchandising.js'

const productRepository = { findBySlug: vi.fn(), findAll: vi.fn(async (): Promise<Product[]> => []) }
vi.mock('../data/productsDb.js', () => ({ productRepository }))

const TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <title>WITD — Wake In The Dream</title>
    <meta name="description" content="Generic." />
    <meta property="og:title" content="WITD" />
    <meta property="og:description" content="Generic." />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://wakeinthedream.com/" />
    <meta property="og:image" content="https://wakeinthedream.com/assets/og/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:title" content="WITD" />
    <meta name="twitter:description" content="Generic." />
    <meta name="twitter:image" content="https://wakeinthedream.com/assets/og/og-image.png" />
  </head>
  <body><div id="root"></div></body>
</html>
`

function fakeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    slug: 'test-tee',
    name: 'Test Tee',
    description: 'desc',
    price: 45,
    priceUSD: null,
    priceEUR: null,
    currency: 'CAD',
    category: 'T-Shirts',
    collection: 'First Drop',
    images: ['/products/test-tee/black-front'],
    imagesByColor: { Black: ['/products/test-tee/black-front'] },
    colors: ['Black'],
    sizes: [],
    availableSizes: [],
    materials: '',
    fit: '',
    careInstructions: '',
    sku: 'SKU',
    tags: [],
    featured: false,
    new: false,
    bestseller: false,
    availability: 'in_stock',
    visibility: 'public',
    fulfillmentProvider: 'printful',
    providerProductId: null,
    providerVariantMappings: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

let distPath: string
let createSsrCatchAllHandler: typeof import('./ssrRouteHandler.js')['createSsrCatchAllHandler']

beforeAll(async () => {
  distPath = mkdtempSync(path.join(tmpdir(), 'witd-ssr-route-test-'))
  writeFileSync(path.join(distPath, 'index.html'), TEMPLATE, 'utf8')
  mkdirSync(path.join(distPath, 'seo'))
  mkdirSync(path.join(distPath, 'assets/hero'), { recursive: true })
  writeFileSync(path.join(distPath, 'assets/hero/ancient-dream-front-520.webp'), '')
  for (const [locale, shop, freedom] of [['en', 'Shop', 'Freedom'], ['fr', 'Boutique', 'Liberté']]) {
    writeFileSync(
      path.join(distPath, `seo/${locale}.json`),
      JSON.stringify({
        meta: { newDropTitle: 'New Drop | WITD', newDropDescription: 'The newest pieces.', product: { plain: '{{name}} | WITD', tee: '{{name}} T-Shirt | WITD', hoodie: '{{name}} Hoodie | WITD', heavyHoodie: '{{name}} Heavy Hoodie, {{gsm}} GSM | WITD' }, categoryTitle: {}, homeTitle: `Home ${locale}`, homeDescription: 'd', shopTitle: `${shop} — WITD`, shopDescription: 'd', discoverTitle: 'Quiz — WITD', discoverDescription: 'd', meaningTitle: 'Meaning — WITD', cartTitle: 'Cart — WITD', helpTitle: 'Help — WITD' },
        themes: { freedom: { name: freedom, body: 'Fewer walls.' } },
        categories: { Hoodies: 'Hoodies', 'T-Shirts': 'T-Shirts' },
        nav: { shop, newDrop: 'New Drop', meaning: 'Meaning', about: 'About', help: 'Help' },
        pages: { help: [{ heading: 'How much is shipping?', text: 'CA$30 <flat>' }], about: [{ heading: 'The Dream', text: 'Most of life.' }] },
        specs: { 'ancient-dream': ['Fabric: 80% organic cotton'] },
        care: 'Care',
        quiz: { shareText: 'My idea: {{name}}.', wear: { hoodies: 'worn as a hoodie' } },
      })
    )
  }
  writeFileSync(path.join(distPath, 'seo/pieces.json'), JSON.stringify({ 'ancient-dream': { gsm: 500, themes: ['time'] } }))
  ;({ createSsrCatchAllHandler } = await import('./ssrRouteHandler.js'))
})

function buildApp() {
  const app = express()
  app.get(/^(?!\/api).*/, createSsrCatchAllHandler(distPath))
  return app
}

describe('SSR catch-all handler — /product/:slug', () => {
  it('returns 400 (not a crash/hang) for a slug segment that is not validly percent-encoded', async () => {
    // "%E0%A4%A" has a trailing "%A" — an incomplete escape — so
    // decodeURIComponent() throws a URIError here. There's no Express-level
    // auto-decode for this raw-regex catch-all route (unlike a ":param"
    // route), so this is the only decode attempt; without the try/catch
    // (and the asyncRouter wrapAsync safety net) this used to be an
    // unhandled rejection that crashed the whole process.
    const app = buildApp()
    const res = await request(app).get('/product/%E0%A4%A')
    expect(res.status).toBe(400)
  })

  it('returns 404 for a validly-encoded slug that does not match any product', async () => {
    productRepository.findBySlug.mockResolvedValue(null)
    const app = buildApp()
    const res = await request(app).get('/product/does-not-exist')
    expect(res.status).toBe(404)
  })

  it('returns 200 with injected meta for a real product', async () => {
    productRepository.findBySlug.mockResolvedValue(fakeProduct())
    const app = buildApp()
    const res = await request(app).get('/product/test-tee')
    expect(res.status).toBe(200)
    expect(res.text).toContain('<title>Test Tee | WITD</title>')
  })
})

describe('SSR catch-all handler — what a page says without scripts', () => {
  it('has the answers on the help page, and the brand story on About', async () => {
    const help = await request(buildApp()).get('/help')
    expect(help.text).toContain('<h2>How much is shipping?</h2><p>CA$30 &lt;flat&gt;</p>')
    const about = await request(buildApp()).get('/about')
    const story = (DEFAULT_MERCHANDISING.origin.en ?? '').split(/\n{2,}/)[0]
    expect(story.length).toBeGreaterThan(20)
    expect(about.text).toContain(story.replace(/'/g, '&#39;'))
    expect(about.text).toContain('<h2>The Dream</h2>')
  })

  it('says what a piece is made of and what it is about', async () => {
    productRepository.findBySlug.mockResolvedValue(fakeProduct({ slug: 'ancient-dream', idea: 'Something older dreamed you.', tags: ['theme:freedom'], careInstructions: 'Wash cold.' }))
    const { text } = await request(buildApp()).get('/product/ancient-dream')
    for (const part of ['Something older dreamed you.', 'Fabric: 80% organic cotton', 'Care: Wash cold.', 'https://wakeinthedream.com/meaning/freedom']) expect(text).toContain(part)
  })
})

describe('SSR catch-all handler — further pages of a list', () => {
  it('gives page 2 an address of its own, but not filters or pages that do not exist', async () => {
    productRepository.findAll.mockResolvedValue(Array.from({ length: 30 }, (_, i) => fakeProduct({ id: `p${i}`, slug: `tee-${i}` })))
    const canonical = async (url: string) => /rel="canonical" href="([^"]+)"/.exec((await request(buildApp()).get(url)).text)?.[1]
    const shop = 'https://wakeinthedream.com/shop'
    expect(await canonical('/shop?page=2')).toBe(`${shop}?page=2`)
    expect(await canonical('/fr/shop/t-shirts?page=2')).toBe('https://wakeinthedream.com/fr/shop/t-shirts?page=2')
    for (const query of ['?page=1', '?page=3', '?page=x', '?color=black', '?color=black&page=2']) expect(await canonical(`/shop${query}`)).toBe(shop)
  })
})

describe('SSR catch-all handler — photo preload', () => {
  const photos = { colors: ['Black', 'Navy'], images: ['/p/a-front', '/p/a-back'], imagesByColor: { Black: ['/p/a-front', '/p/a-back'], Navy: ['/p/n-front', '/p/n-back'] } }

  it('announces the photo the product page opens on, for the color in the link', async () => {
    productRepository.findBySlug.mockResolvedValue(fakeProduct({ ...photos, slug: 'snake-catcher-tee' }))
    const byDefault = await request(buildApp()).get('/product/snake-catcher-tee')
    expect(byDefault.text).toContain('rel="preload" as="image" fetchpriority="high" href="/p/a-back-1400x1750.jpg"')
    const navy = await request(buildApp()).get('/product/snake-catcher-tee?color=Navy')
    expect(navy.text).toContain('href="/p/n-back-1400x1750.jpg"')
  })

  it('announces the first card of the shop, but not when filters are on', async () => {
    productRepository.findAll.mockResolvedValue([
      fakeProduct({ ...photos, slug: 'ancient-dream', category: 'Hoodies' }),
      fakeProduct({ slug: 'got-you-tee', category: 'T-Shirts', images: ['/p/got-front'], imagesByColor: {} }),
    ])
    expect((await request(buildApp()).get('/shop')).text).toContain('href="/p/a-front-600x750.jpg"')
    expect((await request(buildApp()).get('/shop/t-shirts')).text).toContain('href="/p/got-front-600x750.jpg"')
    expect((await request(buildApp()).get('/shop?color=black')).text).not.toContain('as="image"')
  })

  it('still opens the shop when the products cannot be read', async () => {
    productRepository.findAll.mockRejectedValueOnce(new Error('database is down'))
    expect((await request(buildApp()).get('/shop')).status).toBe(200)
  })
})

describe('SSR catch-all handler — other pages', () => {
  it('serves a theme page in the visitor language, with its translations declared', async () => {
    const res = await request(buildApp()).get('/fr/meaning/freedom')
    expect(res.status).toBe(200)
    expect(res.text).toContain('<html lang="fr"')
    expect(res.text).toContain('<title>Liberté | WITD</title>')
    expect(res.text).toContain('hreflang="de" href="https://wakeinthedream.com/de/meaning/freedom"')
    expect(res.text).toContain('BreadcrumbList')
  })

  it('says what a listing page lists, in the page itself', async () => {
    productRepository.findAll.mockResolvedValue([
      fakeProduct({ slug: 'open', name: 'Open <Mind>', createdAt: '2026-05-01T00:00:00Z' }),
      fakeProduct({ slug: 'secret', name: 'Secret', visibility: 'unlisted' }),
      fakeProduct({ slug: 'heavy', name: 'Heavy', category: 'Hoodies', createdAt: '2026-06-01T00:00:00Z' }),
    ])
    const { text } = await request(buildApp()).get('/shop')
    expect(text).toContain('"@type":"ItemList","numberOfItems":2')
    expect(text).toContain('<noscript><main')
    expect(text).toContain('Open &lt;Mind&gt;')
    expect(text).not.toContain('Secret')
    const category = (await request(buildApp()).get('/shop/hoodies')).text
    expect(category).toContain('"numberOfItems":1')
    expect(category).toContain('/product/heavy')
    // The newest first, while no drop has been published.
    await settingsRepository.set(MERCHANDISING_KEY, { drops: [] })
    const drop = await request(buildApp()).get('/new-drop')
    expect(drop.status).toBe(200)
    expect(drop.text.indexOf('/product/heavy')).toBeLessThan(drop.text.indexOf('/product/open'))
    await settingsRepository.set(MERCHANDISING_KEY, null)
  })

  it('opens the drop page on the pieces of the published drop, described by one line of its story', async () => {
    productRepository.findAll.mockResolvedValue([fakeProduct({ slug: 'elastic-reality' }), fakeProduct({ slug: 'not-in-it' })])
    const { text } = await request(buildApp()).get('/new-drop')
    expect(text).toContain('/product/elastic-reality')
    expect(text).not.toContain('/product/not-in-it')
    const [drop] = DEFAULT_MERCHANDISING.drops
    const own = (await request(buildApp()).get(`/new-drop/${drop.slug}`)).text
    const description = /name="description" content="([^"]*)"/.exec(own)![1]
    expect(description.length).toBeLessThan(260)
  })

  it('carries the first photo itself, in the color of the address, outside the app', async () => {
    const colors = { Black: ['/products/t/black-front', '/products/t/black-back'], White: ['/products/t/white-front'] }
    productRepository.findBySlug.mockResolvedValue(fakeProduct({ colors: ['Black', 'White'], imagesByColor: colors }))
    const plain = (await request(buildApp()).get('/product/t')).text
    expect(plain).toMatch(/<div id="root"><\/div>\s*<div id="first-paint" aria-hidden="true"/)
    expect(plain).toContain('src="/api/photo/products/t/black-front-600x750.webp"')
    const white = (await request(buildApp()).get('/product/t?color=White')).text
    expect(white).toContain('src="/api/photo/products/t/white-front-600x750.webp"')
    // Filters decide what comes first, so nothing is promised then.
    productRepository.findAll.mockResolvedValue([fakeProduct()])
    expect((await request(buildApp()).get('/shop?color=black')).text).not.toContain('first-paint')
  })

  it('tells search engines a rating only when buyers gave one that is approved', async () => {
    productRepository.findBySlug.mockResolvedValue(fakeProduct({ id: 'rated' }))
    const page = async () => (await request(buildApp()).get('/product/t')).text
    const review = { productId: 'rated', author: 'A', fit: null, body: 'Text', size: 'M', color: 'Black', createdAt: '2026-12-01T00:00:00.000Z' }
    await reviewRepository.add({ ...review, id: '1', orderId: '1', rating: 1, status: 'pending' })
    expect(await page()).not.toContain('aggregateRating')
    await reviewRepository.add({ ...review, id: '2', orderId: '2', rating: 4, status: 'approved' })
    await reviewRepository.add({ ...review, id: '3', orderId: '3', rating: 5, status: 'approved' })
    expect(await page()).toContain('"aggregateRating":{"@type":"AggregateRating","ratingValue":4.5,"reviewCount":2}')
  })

  it('names what a piece is in its title, once', async () => {
    const title = async (over: Partial<Product>) => {
      productRepository.findBySlug.mockResolvedValue(fakeProduct(over))
      return /<title>(.*?)<\/title>/.exec((await request(buildApp()).get('/product/x')).text)?.[1]
    }
    expect(await title({ name: 'Unbound' })).toBe('Unbound T-Shirt | WITD')
    expect(await title({ name: 'I Am We Tee' })).toBe('I Am We Tee | WITD')
    expect(await title({ slug: 'ancient-dream', name: 'Ancient Dream', category: 'Hoodies' })).toBe('Ancient Dream Heavy Hoodie, 500 GSM | WITD')
  })

  it('answers 404 for a drop that is not published', async () => {
    expect((await request(buildApp()).get('/new-drop/not-out-yet')).status).toBe(404)
  })

  it('answers 404 for a theme that does not exist', async () => {
    expect((await request(buildApp()).get('/meaning/nonsense')).status).toBe(404)
  })

  it('indexes a real category and keeps an unknown one out of search', async () => {
    const real = await request(buildApp()).get('/shop/hoodies')
    expect(real.text).toContain('<title>Hoodies | WITD</title>')
    expect(real.text).not.toContain('noindex')
    expect((await request(buildApp()).get('/shop/umbrellas')).text).toContain('noindex')
  })

  it('knows the new pages, and keeps personal ones out of search', async () => {
    const help = await request(buildApp()).get('/help')
    expect(help.status).toBe(200)
    expect(help.text).not.toContain('noindex')
    const wishlist = await request(buildApp()).get('/wishlist')
    expect(wishlist.status).toBe(200)
    expect(wishlist.text).toContain('noindex')
  })

  it('announces the first-screen picture on the homepage only', async () => {
    expect((await request(buildApp()).get('/')).text).toContain('/assets/hero/ancient-dream-front-820.webp')
    expect((await request(buildApp()).get('/shop')).text).not.toContain('/assets/hero/')
  })
})

describe('SSR catch-all handler — a shared quiz result', () => {
  it('shows the idea, the garment and its own address', async () => {
    productRepository.findBySlug.mockResolvedValue(fakeProduct())
    const { text } = await request(buildApp()).get('/fr/discover?result=freedom&wear=hoodies&piece=test-tee')
    expect(text).toContain('property="og:title" content="My idea: Liberté, worn as a hoodie."')
    expect(text).toContain('property="og:description" content="Fewer walls."')
    expect(text).toContain('property="og:image" content="https://wakeinthedream.com/api/share/test-tee/card.jpg"')
    expect(text).toContain('content="https://wakeinthedream.com/fr/discover?result=freedom&amp;wear=hoodies&amp;piece=test-tee"')
    expect(text).toContain('<link rel="canonical" href="https://wakeinthedream.com/fr/discover" />')
  })

  it('never puts unknown words from the address into the page', async () => {
    productRepository.findBySlug.mockResolvedValue(null)
    for (const query of ['result=constructor', 'result=evilword&wear=evilword', 'result=freedom&wear=evilword&piece=evilword']) {
      const res = await request(buildApp()).get(`/discover?${query}`)
      expect(res.status).toBe(200)
      expect(res.text).not.toContain('evilword')
      expect(res.text).toContain('assets/og/og-image.png')
    }
  })

  it('keeps an early-access piece out of the preview', async () => {
    productRepository.findBySlug.mockResolvedValue(fakeProduct({ visibility: 'unlisted' }))
    const { text } = await request(buildApp()).get('/discover?result=freedom&piece=test-tee')
    expect(text).not.toContain('test-tee')
  })
})
