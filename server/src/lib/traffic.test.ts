import { describe, expect, it, vi } from 'vitest'
import type { Request, Response } from 'express'
import { resolveCampaign } from './traffic.js'

function visit(cookies: Record<string, string> = {}) {
  const cookie = vi.fn()
  return { req: { cookies } as unknown as Request, res: { cookie } as unknown as Response, cookie }
}
const tags = { utm_source: 'instagram', utm_medium: 'paid', utm_campaign: 'drop 001', utm_content: 'video-2', utm_term: 'hoodie' }

describe('campaign tags', () => {
  it('keeps all five from the link to the order', () => {
    const first = visit()
    expect(resolveCampaign(first.req, first.res, tags)).toEqual(tags)
    const [name, value] = first.cookie.mock.calls[0]
    const later = visit({ [name]: value })
    expect(resolveCampaign(later.req, later.res)).toEqual(tags)
    expect(later.cookie).not.toHaveBeenCalled()
  })

  it('stays with the first link of a visit', () => {
    const v = visit({ witd_utm: 'utm_campaign=first' })
    expect(resolveCampaign(v.req, v.res, tags)).toEqual({ utm_campaign: 'first' })
  })

  it('never keeps anything that could point to a person', () => {
    const v = visit()
    const given = { utm_source: 'me@example.com', utm_term: '+1 5551234567', utm_medium: 7, utm_content: '<b>', email: 'a' }
    expect(resolveCampaign(v.req, v.res, given)).toBeNull()
    expect(v.cookie).not.toHaveBeenCalled()
  })
})
