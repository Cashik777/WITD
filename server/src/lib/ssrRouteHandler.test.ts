import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { describe, expect, it, vi, beforeAll } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { Product } from '../models/Product.js'

const productRepository = { findBySlug: vi.fn() }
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
    expect(res.text).toContain('<title>Test Tee — WITD</title>')
  })
})
