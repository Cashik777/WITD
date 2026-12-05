import bcrypt from 'bcryptjs'
import { createHmac, timingSafeEqual } from 'crypto'

const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days — admin's session length

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET
  if (!secret) throw new Error('SESSION_SECRET is not set.')
  return secret
}

export const isAuthConfigured = Boolean(process.env.SESSION_SECRET)

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

// ttlMs used to be hardcoded to the 7-day default regardless of caller —
// the customer session cookie (see routes/account.ts) was set with a
// 30-day maxAge, but every token actually stopped verifying after 7 days
// since that's all signSession ever baked into the signature, silently
// logging customers out 23 days earlier than the cookie implied.
export function signSession(userId: string, ttlMs: number = DEFAULT_SESSION_TTL_MS): string {
  const expires = Date.now() + ttlMs
  const payload = `${userId}.${expires}`
  const sig = createHmac('sha256', sessionSecret()).update(payload).digest('hex')
  return Buffer.from(`${payload}.${sig}`).toString('base64url')
}

export function verifySession(token: string): string | null {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8')
    const [userId, expiresStr, sig] = decoded.split('.')
    if (!userId || !expiresStr || !sig) return null
    if (Date.now() > Number(expiresStr)) return null
    const expected = createHmac('sha256', sessionSecret()).update(`${userId}.${expiresStr}`).digest('hex')
    const a = Buffer.from(sig)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    return userId
  } catch {
    return null
  }
}
