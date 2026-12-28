import { describe, expect, it, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import { asyncRouter, wrapAsync } from './asyncRouter.js'

describe('wrapAsync', () => {
  it('forwards a rejected promise to next(err) instead of letting it become an unhandled rejection', async () => {
    const next = vi.fn()
    const handler = wrapAsync(async () => {
      throw new Error('boom')
    })
    await handler({} as never, {} as never, next)
    expect(next).toHaveBeenCalledTimes(1)
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error)
  })

  it('does not call next() when the handler resolves normally', async () => {
    const next = vi.fn()
    const handler = wrapAsync(async () => {})
    await handler({} as never, {} as never, next)
    expect(next).not.toHaveBeenCalled()
  })
})

describe('asyncRouter', () => {
  it('turns a thrown error (e.g. a simulated database failure) in an async route into a clean error response instead of crashing the process', async () => {
    const router = asyncRouter()
    router.get('/boom', async () => {
      throw new Error('database connection lost')
    })
    const app = express()
    app.use(router)
    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: 'handled' })
    })

    const res = await request(app).get('/boom')
    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: 'handled' })
  })

  it('wraps every handler in a multi-handler chain, not just the last one', async () => {
    const router = asyncRouter()
    const middleware = async () => {
      throw new Error('middleware failure')
    }
    const handler = async (_req: express.Request, res: express.Response) => {
      res.json({ ok: true })
    }
    router.get('/chain', middleware, handler)
    const app = express()
    app.use(router)
    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: 'handled' })
    })

    const res = await request(app).get('/chain')
    expect(res.status).toBe(500)
  })
})
