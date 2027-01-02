import express from 'express'
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Product } from '../models/Product.js'

let product = { id: 'p1', slug: 'got-you-tee', availability: 'sold_out', visibility: 'public' } as Product
vi.mock('../data/productsDb.js', () => ({ productRepository: { findById: async (id: string) => (id === 'p1' ? product : null) } }))
const sendRestockEmail = vi.fn(async (_to: string, _product: Product, _locale: string) => 'id')
vi.mock('../lib/email.js', () => ({ isEmailConfigured: true, sendRestockEmail }))
const { restockRouter } = await import('./restock.js')
const { restockRepository } = await import('../data/restockDb.js')
const { tellWaiting } = await import('../lib/restock.js')
const app = express().use(express.json()).use('/api', restockRouter)
const ask = (body: object) => request(app).post('/api/restock').send({ productId: 'p1', email: 'Mara@Example.com ', locale: 'fr', ...body })

beforeEach(() => {
  product = { ...product, availability: 'sold_out' }
  sendRestockEmail.mockClear()
})

describe('telling somebody a piece is back', () => {
  it('keeps the address, sends one email when the piece returns, then forgets the address', async () => {
    expect((await ask({})).status).toBe(201)
    expect((await ask({})).status).toBe(201)
    expect(await restockRepository.waiting('p1')).toEqual([{ productId: 'p1', email: 'mara@example.com', locale: 'fr' }])
    expect(await tellWaiting(product)).toBe(0)

    product = { ...product, availability: 'in_stock' }
    sendRestockEmail.mockRejectedValueOnce(new Error('down'))
    expect(await tellWaiting(product)).toBe(0)
    expect(await restockRepository.waiting('p1')).toHaveLength(1)
    expect(await tellWaiting(product)).toBe(1)
    expect(sendRestockEmail).toHaveBeenLastCalledWith('mara@example.com', product, 'fr')
    expect(await restockRepository.waiting('p1')).toEqual([])
    expect(await tellWaiting(product)).toBe(0)
  })

  it('takes no broken address, no unknown piece and no piece that can be bought', async () => {
    expect((await ask({ email: 'mara' })).body.code).toBe('badEmail')
    expect((await ask({ productId: 'p2' })).status).toBe(404)
    product = { ...product, availability: 'in_stock' }
    expect((await ask({})).status).toBe(404)
  })
})
