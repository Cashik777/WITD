import { beforeEach, describe, expect, it, vi } from 'vitest'
import cookieParser from 'cookie-parser'
import express from 'express'
import request from 'supertest'

const products = [
  { id: 'p1', slug: 'public-tee', name: 'Public', category: 'T-Shirts', visibility: 'public', images: ['/products/x/front'], updatedAt: '2026-12-01T00:00:00Z', providerProductId: '123', providerVariantMappings: { 'black-m': '987' } },
  { id: 'p2', slug: 'secret-tee', name: 'Secret', category: 'T-Shirts', visibility: 'unlisted', images: [], updatedAt: '2026-12-01T00:00:00Z', providerProductId: '124', providerVariantMappings: {} },
]
vi.mock('../data/productsDb.js', () => ({
  productRepository: { findAll: vi.fn(async () => products), findById: vi.fn(async (id: string) => products.find((p) => p.id === id)) },
}))
const recordStoreEvent = vi.fn(async () => {})
vi.mock('../data/trafficDb.js', async (original) => ({
  ...(await original<typeof import('../data/trafficDb.js')>()),
  trafficRepository: { recordStoreEvent, recordEvent: vi.fn(async () => {}) },
}))

const { sitemapRouter } = await import('./sitemap.js')
const { trackRouter } = await import('./track.js')
const { merchandisingRouter } = await import('./merchandising.js')
const { productsRouter } = await import('./products.js')

const app = express()
  .use(express.json(), cookieParser())
  .use(sitemapRouter)
  .use('/api', trackRouter, merchandisingRouter, productsRouter)

beforeEach(() => recordStoreEvent.mockClear())

describe('sitemap', () => {
  it('lists public pieces in every language and never an early-access one', async () => {
    const { text } = await request(app).get('/sitemap.xml')
    expect(text).toContain('<loc>https://wakeinthedream.com/product/public-tee</loc>')
    expect(text).toContain('<loc>https://wakeinthedream.com/de/product/public-tee</loc>')
    expect(text).toContain('<loc>https://wakeinthedream.com/shop/t-shirts</loc>')
    expect(text).toContain('<loc>https://wakeinthedream.com/help</loc>')
    expect(text).not.toContain('secret-tee')
    expect(text).not.toContain('/checkout')
  })
})

describe('storefront product list', () => {
  it('does not send supplier ids to the browser', async () => {
    const { text } = await request(app).get('/api/products?view=storefront')
    expect(text).toContain('public-tee')
    expect(text).not.toContain('987')
    expect(text).not.toContain('"123"')
    expect(text).not.toContain('secret-tee')
  })
})

describe('store events', () => {
  const send = (body: object) => request(app).post('/api/track').set('User-Agent', 'Mozilla/5.0').send(body)

  it('counts a known event with its detail', async () => {
    expect((await send({ type: 'quiz_completed', detail: 'freedom' })).status).toBe(200)
    expect(recordStoreEvent).toHaveBeenCalledWith(expect.objectContaining({ event: 'quiz_completed', detail: 'freedom' }))
  })

  it('never stores free text such as an email address', async () => {
    await send({ type: 'search', detail: 'someone@example.com' })
    expect(recordStoreEvent).toHaveBeenCalledWith(expect.objectContaining({ event: 'search', detail: '' }))
  })

  it('refuses an unknown event', async () => {
    expect((await send({ type: 'made_up' })).status).toBe(400)
    expect(recordStoreEvent).not.toHaveBeenCalled()
  })
})

describe('merchandising', () => {
  it('serves the default layout when nothing has been saved', async () => {
    const { body } = await request(app).get('/api/merchandising')
    expect(body.merchandising.heroSlug).toBe('ancient-dream')
    expect(body.merchandising.bestsellers).toEqual([])
  })
})
