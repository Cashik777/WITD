import { Router, type RequestHandler, type Router as ExpressRouter } from 'express'

// Express 4 does not forward a rejected promise from an async route handler
// into its own error pipeline — a thrown/rejected error in an `async (req,
// res) => {...}` handler becomes an unhandled promise rejection, which
// crashes the entire Node process (taking the whole site down for every
// visitor, not just the one bad request). This hit in practice: a malformed
// URL segment made decodeURIComponent() throw a URIError inside an async
// handler and killed the server. The same class of bug applies to ANY
// thrown error in ANY async handler — a database outage included.
//
// wrapAsync/asyncRouter funnel that rejection into Express's normal
// next(err) error-handling path instead (see the final error-handling
// middleware in index.ts), the same way Express 5's built-in behavior
// works — without bumping the whole app to Express 5.
export function wrapAsync(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

const WRAPPED_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const

// Drop-in replacement for Router() — every handler registered through
// .get/.post/.put/.patch/.delete (including each handler in a multi-handler
// chain, e.g. an auth middleware followed by the real handler) is wrapped
// with wrapAsync automatically, so existing route files don't need every
// individual handler touched by hand.
export function asyncRouter(): ExpressRouter {
  const router = Router()
  for (const method of WRAPPED_METHODS) {
    const original = router[method].bind(router)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(router as any)[method] = (path: unknown, ...handlers: RequestHandler[]) =>
      (original as (...args: unknown[]) => ExpressRouter)(path, ...handlers.map(wrapAsync))
  }
  return router
}
