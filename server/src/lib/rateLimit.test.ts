import { describe, expect, it } from 'vitest'
import type { Request } from 'express'
import { rateLimitKey } from './rateLimit.js'

const key = (ip: string) => rateLimitKey({ headers: { 'cf-connecting-ip': ip } } as unknown as Request)

describe('who an attempt is counted against', () => {
  it('is one IPv4 address', () => {
    expect(key('203.0.113.7')).toBe('203.0.113.7')
    expect(key('203.0.113.7')).not.toBe(key('203.0.113.8'))
  })

  it('is a whole IPv6 connection, however many addresses it uses', () => {
    expect(key('2001:db8:1:2::1')).toBe(key('2001:db8:1:2:ffff::9'))
    expect(key('2001:db8:1:2::1')).not.toBe(key('2001:db9:1:2::1'))
  })
})
