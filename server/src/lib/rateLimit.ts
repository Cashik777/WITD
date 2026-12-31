import type { Request } from 'express'
import { ipKeyGenerator } from 'express-rate-limit'

// Traffic reaches this app as Client -> Cloudflare -> Render -> here (the
// live domain is proxied through Cloudflare; verify with `curl -I` against
// wakeinthedream.com — look for a `server: cloudflare` response header).
// Cloudflare's own `cf-connecting-ip` header is the one header in that
// chain guaranteed to be the real client IP, set by Cloudflare itself and
// not forgeable by the client (Cloudflare overwrites rather than appends
// to it) — so prefer it over Express's `req.ip`, which depends on getting
// Render's exact X-Forwarded-For hop count right (Render appends its own
// hop rather than replacing the header, and that count isn't documented).
// Falls back to req.ip for traffic that reaches the app without going
// through Cloudflare at all (e.g. hitting the onrender.com URL directly).
//
// One home connection owns a whole block of IPv6 addresses and can use a new
// one for every request, so those are counted by block (ipKeyGenerator).
export function rateLimitKey(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip']
  if (typeof cfIp === 'string' && cfIp) return ipKeyGenerator(cfIp)
  return req.ip ? ipKeyGenerator(req.ip) : 'unknown'
}
