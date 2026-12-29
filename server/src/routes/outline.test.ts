import express from 'express'
import request from 'supertest'
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchOutline = vi.fn<(id: string) => Promise<Buffer | null>>()
vi.mock('../lib/r2.js', () => ({ fetchOutline }))
const { outlineRouter } = await import('./outline.js')
const app = express().use('/api', outlineRouter)
const ID = '15252778-ee02-45ae-a8b9-665daa4e7f9d'

beforeEach(() => {
  fetchOutline.mockReset()
})

describe('GET /api/outline/:file', () => {
  it('passes the saved outline on, to be kept for good', async () => {
    fetchOutline.mockResolvedValue(Buffer.from('outline'))
    const res = await request(app).get(`/api/outline/${ID}.webp`)
    expect(fetchOutline).toHaveBeenCalledWith(ID)
    expect(res.headers['content-type']).toBe('image/webp')
    expect(res.headers['cache-control']).toContain('immutable')
    expect(res.body.toString()).toBe('outline')
  })

  it('shows the whole photo when the outline cannot be loaded', async () => {
    fetchOutline.mockRejectedValue(new Error('storage is down'))
    const res = await request(app).get(`/api/outline/${ID}.webp`)
    expect(res.headers['cache-control']).toBe('no-store')
    const { data, info } = await sharp(res.body).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    expect(data[info.channels - 1]).toBe(255)
  })

  it('does not ask the storage for anything but an outline', async () => {
    for (const file of ['..%2Fsecret.webp', 'abc.webp', `${ID}.jpg`]) {
      expect((await request(app).get(`/api/outline/${file}`)).status).toBe(404)
    }
    expect(fetchOutline).not.toHaveBeenCalled()
  })
})
