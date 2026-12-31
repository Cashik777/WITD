// Discord itself is never called: every request to it is a double.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { Order } from '../models/Order.js'

vi.stubEnv('DATABASE_URL', '')
vi.mock('../lib/discord.js', () => ({
  verifyOrderState: (state: string) => (state === 'forged' ? null : state),
  exchangeCodeForToken: async (code: string) => `token-${code}`,
  discordUserId: async (token: string) => token.replace('token-', ''),
  addMemberToGuildWithRole,
  guildChannelUrl: () => 'https://discord.com/channels/1/2',
}))
const addMemberToGuildWithRole = vi.fn(async () => {})

const { orderRepository } = await import('../data/db.js')
const { discordAuthRouter } = await import('./discordAuth.js')
const app = express().use('/api', discordAuthRouter)

let n = 0
const newOrder = async (over: Partial<Order> = {}) => {
  const id = `order-${++n}`
  await orderRepository.create({ id, stripeSessionId: `cs_${id}`, orderNumber: `WITD-${n}`, paymentStatus: 'paid', discordVerifiedAt: null, customer: {}, createdAt: '', ...over } as Order)
  return id
}
const enter = async (order: string, account: string) =>
  (await request(app).get('/api/discord/callback').query({ code: account, state: order })).headers.location

beforeEach(() => addMemberToGuildWithRole.mockClear())

describe('one order opens the community for one Discord account', () => {
  it('lets the buyer in, and in again if something went wrong the first time', async () => {
    const order = await newOrder()
    expect(await enter(order, 'anna')).toContain('success=1')
    expect(await enter(order, 'anna')).toContain('success=1')
  })

  it('refuses a second account, even with a link that is still valid', async () => {
    const order = await newOrder()
    await enter(order, 'anna')
    addMemberToGuildWithRole.mockClear()
    expect(await enter(order, 'ben')).toContain('error=already_used')
    expect(addMemberToGuildWithRole).not.toHaveBeenCalled()
  })

  it('lets only one of two in when both arrive at once', async () => {
    const order = await newOrder()
    const places = await Promise.all([enter(order, 'anna'), enter(order, 'ben')])
    expect(places.filter((p) => p.includes('success=1'))).toHaveLength(1)
  })

  it('refuses a refunded order, a used one from before, and a forged link', async () => {
    expect(await enter(await newOrder({ paymentStatus: 'refunded' }), 'anna')).toContain('error=not_found')
    expect(await enter(await newOrder({ discordVerifiedAt: '2026-10-01T00:00:00Z' }), 'anna')).toContain('error=already_used')
    expect(await enter('forged', 'anna')).toContain('error=expired')
    expect(addMemberToGuildWithRole).not.toHaveBeenCalled()
  })
})

describe('which account a refunded order had let in', () => {
  it('is named only when no other paid order of theirs still counts', async () => {
    const [first, second] = [await newOrder(), await newOrder()]
    await enter(first, 'carl')
    expect(await orderRepository.discordAccountOnlyFrom(first)).toBe('carl')
    await enter(second, 'carl')
    expect(await orderRepository.discordAccountOnlyFrom(first)).toBeNull()
    await orderRepository.update(second, { paymentStatus: 'refunded' })
    expect(await orderRepository.discordAccountOnlyFrom(first)).toBe('carl')
    expect(await orderRepository.discordAccountOnlyFrom(await newOrder())).toBeNull()
  })
})
