import { describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { Product } from '../models/Product.js'

const productRepository = {
  findAll: vi.fn(),
  findBySlug: vi.fn(),
  findById: vi.fn(),
}
vi.mock('../data/productsDb.js', () => ({ productRepository }))
vi.mock('../lib/printfulStock.js', () => ({ getLiveAvailability: vi.fn().mockResolvedValue(null) }))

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
    images: [],
    imagesByColor: {},
    colors: [],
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

async function buildApp() {
  const { productsRouter } = await import('./products.js')
  const app = express()
  app.use('/api', productsRouter)
  return app
}

describe('GET /products/by-collection/:collection', () => {
  it('does not crash on a segment that only becomes malformed after Express\'s own decode — matches cleanly against no real collection instead', async () => {
    productRepository.findAll.mockResolvedValue([fakeProduct({ collection: 'First Drop' })])
    const app = await buildApp()

    // Express decodes ":collection" once itself before this route ever sees
    // it. "%25E0%25A4%25A" decodes cleanly on that first pass (%25 -> "%"
    // three times) into the literal string "%E0%A4%A" — a second,
    // redundant decodeURIComponent() call used to then choke on that
    // string's trailing "%A" (an incomplete escape) and throw a URIError
    // inside an async handler, which Express 4 never catches: the request
    // just hangs forever instead of getting a response (and in a real
    // server, the unhandled rejection takes the whole process down).
    const res = await request(app).get('/api/products/by-collection/%25E0%25A4%25A')
    expect(res.status).toBe(200)
    expect(res.body.products).toEqual([])
  })

  it('still matches a real collection name that happens to contain a percent sign once decoded', async () => {
    productRepository.findAll.mockResolvedValue([fakeProduct({ collection: '50% Off' })])
    const app = await buildApp()
    const res = await request(app).get(`/api/products/by-collection/${encodeURIComponent('50% Off')}`)
    expect(res.status).toBe(200)
    expect(res.body.products).toHaveLength(1)
  })
})

describe('GET /api/products?view=storefront', () => {
  it('sends the texts of one language only', async () => {
    productRepository.findAll.mockResolvedValue([fakeProduct({ translations: { fr: { name: 'Essai' }, de: { name: 'Probe' } } })])
    const app = await buildApp()
    const texts = async (query: string) => (await request(app).get(`/api/products?view=storefront${query}`)).body.products[0].translations
    expect(await texts('&lang=fr')).toEqual({ fr: { name: 'Essai' } })
    expect(await texts('&lang=en')).toEqual({})
    expect(await texts('&lang=es')).toEqual({})
    // Pages opened before this existed ask without a language.
    expect(await texts('')).toEqual({ fr: { name: 'Essai' }, de: { name: 'Probe' } })
  })
})
