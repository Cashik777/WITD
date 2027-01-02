import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import express from 'express'
import request from 'supertest'
import sharp from 'sharp'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchUploadedPhoto = vi.fn<(name: string, size: string) => Promise<Buffer>>()
vi.mock('../lib/r2.js', () => ({ fetchUploadedPhoto, uploadedPhotoUrl: (n: string, s: string) => `https://storage.test/${n}-${s}.jpg` }))
const { createPhotoRouter } = await import('./photo.js')

const photo = () => sharp({ create: { width: 60, height: 75, channels: 3, background: '#333' } }).jpeg().toBuffer()
const dist = mkdtempSync(path.join(tmpdir(), 'witd-photo-'))
mkdirSync(path.join(dist, 'products/tee'), { recursive: true })
writeFileSync(path.join(dist, 'products/tee/black-front-600x750.jpg'), await photo())
writeFileSync(path.join(dist, 'secret-600x750.jpg'), await photo())
afterAll(() => rmSync(dist, { recursive: true }))

const app = express().use('/api', createPhotoRouter(dist))
const id = (n: number) => `15252778-ee02-45ae-a8b9-66${String(n).padStart(10, '0')}`
beforeEach(() => fetchUploadedPhoto.mockReset())

describe('GET /api/photo', () => {
  it('asks the storage once and keeps the answer', async () => {
    fetchUploadedPhoto.mockImplementation(photo)
    const get = () => request(app).get(`/api/photo/uploads/${id(1)}-cut-1400x1750.webp`)
    const answers = [...(await Promise.all([get(), get()])), await get()]
    expect(answers.map((a) => a.status)).toEqual([200, 200, 200])
    expect(answers[0].headers['content-type']).toBe('image/webp')
    expect(answers[0].headers['cache-control']).toContain('immutable')
    expect(fetchUploadedPhoto).toHaveBeenCalledTimes(1)
    expect(fetchUploadedPhoto).toHaveBeenCalledWith(`${id(1)}-cut`, '1400x1750')
  })

  it('converts our own files too, which may change under the same name', async () => {
    const res = await request(app).get('/api/photo/products/tee/black-front-600x750.webp')
    expect([res.status, res.headers['content-type']]).toEqual([200, 'image/webp'])
    expect(res.headers['cache-control']).not.toContain('immutable')
  })

  it('makes the smaller sizes of a photo kept only once', async () => {
    const stored = await sharp({ create: { width: 1400, height: 1750, channels: 3, background: '#333' } }).webp().toBuffer()
    writeFileSync(path.join(dist, 'products/tee/navy-worn-1.webp'), stored)
    const get = (size: string) => request(app).get(`/api/photo/products/tee/navy-worn-1-${size}.webp`).buffer().parse((r, done) => {
      const parts: Buffer[] = []
      r.on('data', (part: Buffer) => parts.push(part)).on('end', () => done(null, Buffer.concat(parts)))
    })
    expect((await get('1400x1750')).body.equals(stored)).toBe(true)
    const small = await sharp((await get('600x750')).body).metadata()
    expect([small.format, small.width, small.height]).toEqual(['webp', 600, 750])
  })

  it('sends a ready photo as it is, without touching the storage', async () => {
    const make = (w: number) => sharp({ create: { width: w, height: (w * 5) / 4, channels: 3, background: '#333' } }).webp().toBuffer()
    mkdirSync(path.join(dist, 'photo/uploads'), { recursive: true })
    for (const w of [96, 600, 900, 1400]) writeFileSync(path.join(dist, `photo/uploads/${id(5)}-${w}.webp`), await make(w))
    const width = async (size: string) => {
      const res = await request(app).get(`/api/photo/uploads/${id(5)}-${size}.webp`).buffer().parse((r, done) => {
        const parts: Buffer[] = []
        r.on('data', (part: Buffer) => parts.push(part)).on('end', () => done(null, Buffer.concat(parts)))
      })
      expect(res.headers['cache-control']).toContain('immutable')
      return (await sharp(res.body).metadata()).width
    }
    expect([await width('96x120'), await width('400x500'), await width('600x750'), await width('900x1125'), await width('1400x1750')]).toEqual([96, 600, 600, 900, 1400])
    expect(fetchUploadedPhoto).not.toHaveBeenCalled()
  })

  it('makes the phone size of a new upload from its largest photo', async () => {
    fetchUploadedPhoto.mockImplementation(photo)
    expect((await request(app).get(`/api/photo/uploads/${id(6)}-900x1125.webp`)).status).toBe(200)
    expect(fetchUploadedPhoto).toHaveBeenCalledWith(id(6), '1400x1750')
  })

  it('sends the visitor to the original when it cannot help, and tries again next time', async () => {
    fetchUploadedPhoto.mockRejectedValueOnce(new Error('down')).mockImplementation(photo)
    const get = () => request(app).get(`/api/photo/uploads/${id(2)}-600x750.webp`)
    const failed = await get()
    expect([failed.status, failed.headers.location]).toEqual([302, `https://storage.test/${id(2)}-600x750.jpg`])
    expect((await get()).status).toBe(200)
  })

  it('serves nothing but product photos in the known sizes', async () => {
    for (const file of [
      'products/..%2F..%2Fsecret-600x750.webp',
      'products/secret-600x750.webp',
      'uploads/a-600x750.webp',
      `uploads/${id(3)}-9000x9000.webp`,
      `uploads/${id(3)}-600x750.jpg`,
    ]) {
      expect((await request(app).get(`/api/photo/${file}`)).status, file).toBe(404)
    }
    expect(fetchUploadedPhoto).not.toHaveBeenCalled()
  })
})
