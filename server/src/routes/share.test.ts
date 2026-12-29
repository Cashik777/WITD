import { mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import express from 'express'
import request from 'supertest'
import sharp from 'sharp'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const findBySlug = vi.fn()
vi.mock('../data/productsDb.js', () => ({ productRepository: { findBySlug } }))
vi.mock('./merchandising.js', () => ({ loadMerchandising: async () => ({ backFirst: ['back-tee'] }) }))
const { createShareRouter } = await import('./share.js')

const piece = (over = {}) => ({
  slug: 'tee',
  visibility: 'public',
  colors: ['Black'],
  images: [],
  imagesByColor: { Black: ['/products/tee/front', '/products/tee/back'] },
  ...over,
})
const code = (base: string) => {
  let h = 0x811c9dc5
  for (let i = 0; i < base.length; i++) h = Math.imul(h ^ base.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}
let dist: string
const app = () => express().use('/api', createShareRouter(dist))

beforeAll(async () => {
  dist = mkdtempSync(path.join(tmpdir(), 'witd-share-test-'))
  for (const dir of ['products/tee', 'assets/cuts', 'seo']) mkdirSync(path.join(dist, dir), { recursive: true })
  const photo = (background: string) => sharp({ create: { width: 140, height: 175, channels: 3, background } }).jpeg().toBuffer()
  writeFileSync(path.join(dist, 'products/tee/front-1400x1750.jpg'), await photo('#ff0000'))
  writeFileSync(path.join(dist, 'products/tee/back-1400x1750.jpg'), await photo('#0000ff'))
  writeFileSync(path.join(dist, 'products/tee/front-600x750.jpg'), await photo('#ff0000'))
  // An outline that keeps the middle and drops the corners.
  const outline = await sharp({ create: { width: 100, height: 125, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 50, height: 60, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } } }])
    .webp()
    .toBuffer()
  writeFileSync(path.join(dist, 'assets/cuts/a.webp'), outline)
  writeFileSync(path.join(dist, 'seo/photo-cuts.json'), JSON.stringify({ a: code('/products/tee/front') + code('/products/tee/back') }))
})
beforeEach(() => {
  findBySlug.mockReset()
})

const pixel = async (image: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const at = (y * info.width + x) * 4
  return [...data.subarray(at, at + 4)]
}

describe('GET /api/share/:slug/:file', () => {
  it('cuts the garment out of its photo', async () => {
    findBySlug.mockResolvedValue(piece())
    const res = await request(app()).get('/api/share/tee/garment.webp')
    expect(res.headers['content-type']).toBe('image/webp')
    expect((await pixel(res.body, 5, 5))[3]).toBe(0)
    const [r, , b, a] = await pixel(res.body, 500, 625)
    expect(r).toBeGreaterThan(200)
    expect(b).toBeLessThan(60)
    expect(a).toBe(255)
  })

  it('leads with the back where the shop does', async () => {
    findBySlug.mockResolvedValue(piece({ slug: 'back-tee' }))
    const res = await request(app()).get('/api/share/back-tee/garment.webp')
    expect((await pixel(res.body, 500, 625))[2]).toBeGreaterThan(200)
  })

  it('makes a link card in the size networks expect', async () => {
    findBySlug.mockResolvedValue(piece())
    const res = await request(app()).get('/api/share/tee/card.jpg')
    expect(res.headers['content-type']).toBe('image/jpeg')
    expect(await sharp(res.body).metadata()).toMatchObject({ width: 1200, height: 630 })
  })

  it('refuses unknown pieces and files, early-access pieces, and photos that are not ours', async () => {
    findBySlug.mockResolvedValue(null)
    expect((await request(app()).get('/api/share/nope/card.jpg')).status).toBe(404)
    findBySlug.mockResolvedValue(piece({ visibility: 'unlisted' }))
    expect((await request(app()).get('/api/share/tee/card.jpg')).status).toBe(404)
    findBySlug.mockResolvedValue(piece())
    expect((await request(app()).get('/api/share/tee/toString')).status).toBe(404)
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const base of ['http://127.0.0.1/x', '/products/../../secret', 'https://evil.example/uploads/a']) {
      findBySlug.mockResolvedValue(piece({ imagesByColor: { Black: [base] } }))
      expect((await request(app()).get('/api/share/tee/card.jpg')).status).toBe(502)
    }
    quiet.mockRestore()
  })
})
