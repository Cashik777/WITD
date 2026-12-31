import { beforeEach, describe, expect, it, vi } from 'vitest'

const saved = new Map<string, string>()
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  },
})
const { adAction, adEvent, allowAdEvents, connectAdService } = await import('./adEvents')
const send = vi.fn()
connectAdService(send)
const items = [{ id: 'p1', quantity: 2, price: 58 }]

beforeEach(() => {
  saved.clear()
  send.mockReset()
})

describe('events for advertising services', () => {
  it('stay on the site until the visitor agrees, and again once they change their mind', () => {
    adEvent('add_to_cart', items)
    expect(send).not.toHaveBeenCalled()
    allowAdEvents(true)
    adEvent('add_to_cart', items)
    expect(send).toHaveBeenCalledWith({ name: 'add_to_cart', items, value: 116, currency: 'CAD', id: undefined })
    allowAdEvents(false)
    adEvent('add_to_cart', items)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('carry what was done under the usual names, never the details', () => {
    allowAdEvents(true)
    adAction('quiz_completed')
    adAction('view_artwork')
    expect(send.mock.calls.map(([e]) => e)).toEqual(
      ['quiz_complete', 'view_artwork'].map((name) => ({ name, items: [], value: 0, currency: 'CAD', id: undefined }))
    )
  })

  it('count a purchase once, with what was really charged', () => {
    allowAdEvents(true)
    adEvent('purchase', items, { orderNumber: 'WITD-1', total: 146 })
    adEvent('purchase', items, { orderNumber: 'WITD-1', total: 146 })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0]).toMatchObject({ value: 146, id: 'WITD-1' })
  })
})
