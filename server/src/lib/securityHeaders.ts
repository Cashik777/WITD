import type { RequestHandler } from 'express'
import helmet from 'helmet'

// crossOriginEmbedderPolicy is off and the contentSecurityPolicy says little
// on purpose: the frontend relies on React inline style props (blocked by a
// default style-src) and loads product photos cross-origin (blocked by
// default COEP), so strict defaults would break real pages. The three rules
// kept touch nothing the site uses: no plugins, no <base> from elsewhere, and
// no other site may put the shop in a frame.
const headers = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      // Helmet refuses to start without a default-src unless told it is meant.
      defaultSrc: helmet.contentSecurityPolicy.dangerouslyDisableDefaultSrc,
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
})

export const securityHeaders: RequestHandler = (req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  headers(req, res, next)
}
