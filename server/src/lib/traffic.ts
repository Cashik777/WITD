import type { Request, Response } from 'express'

const SOURCE_COOKIE = 'witd_src'
const isHttps = (process.env.FRONTEND_URL || '').startsWith('https')

// Codes a ?s= link is expected to use, plus the longer names a plain
// ?utm_source= is more likely to carry in the wild — both normalize to the
// same short code so the rest of the system only ever deals with one
// vocabulary.
const CODE_ALIASES: Record<string, string> = {
  ig: 'ig',
  instagram: 'ig',
  tt: 'tt',
  tiktok: 'tt',
  yt: 'yt',
  youtube: 'yt',
  fb: 'fb',
  facebook: 'fb',
  th: 'th',
  threads: 'th',
  pin: 'pin',
  pinterest: 'pin',
  x: 'x',
  twitter: 'x',
  snap: 'snap',
  snapchat: 'snap',
  dc: 'dc',
  discord: 'dc',
  em: 'em',
  email: 'em',
}

export const KNOWN_SOURCES = [
  'ig',
  'tt',
  'yt',
  'fb',
  'th',
  'pin',
  'x',
  'snap',
  'dc',
  'em',
  'google',
  'search',
  'direct',
  'other',
] as const
export type TrafficSource = (typeof KNOWN_SOURCES)[number]

// Only consulted when there's no explicit ?s=/utm_source= tag — classifies
// the referring page's hostname instead. Google gets its own named bucket
// (explicitly requested); every other search engine falls into the generic
// "search" bucket rather than each getting a dedicated one.
const REFERRER_DOMAINS: { pattern: RegExp; source: TrafficSource }[] = [
  { pattern: /(^|\.)google\.[a-z.]+$/, source: 'google' },
  { pattern: /(^|\.)(bing|yahoo|duckduckgo|baidu|yandex)\.[a-z.]+$/, source: 'search' },
  { pattern: /(^|\.)instagram\.com$/, source: 'ig' },
  { pattern: /(^|\.)tiktok\.com$/, source: 'tt' },
  { pattern: /(^|\.)youtube\.com$/, source: 'yt' },
  { pattern: /(^|\.)facebook\.com$/, source: 'fb' },
  { pattern: /(^|\.)threads\.(net|com)$/, source: 'th' },
  { pattern: /(^|\.)pinterest\.[a-z.]+$/, source: 'pin' },
  { pattern: /(^|\.)(x\.com|twitter\.com)$/, source: 'x' },
  { pattern: /(^|\.)snapchat\.com$/, source: 'snap' },
  { pattern: /(^|\.)discord(app)?\.com$/, source: 'dc' },
]

function classifyCode(raw: string | undefined): TrafficSource | null {
  if (!raw) return null
  const normalized = CODE_ALIASES[raw.toLowerCase()]
  return normalized ? (normalized as TrafficSource) : 'other'
}

function classifyReferrer(referrer: string | undefined): TrafficSource | null {
  if (!referrer) return null
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '')
    for (const { pattern, source } of REFERRER_DOMAINS) {
      if (pattern.test(host)) return source
    }
  } catch {
    // Malformed referrer value — fall through to the direct/other default.
  }
  return null
}

interface SourceInput {
  /** The ?s= or ?utm_source= value read off the current page's URL, if any. */
  code?: string
  /** document.referrer, forwarded by the client as plain text. */
  referrer?: string
}

// First-touch wins for the whole browser session: once the session cookie
// is set, every later call (another /api/track event, or checkout) just
// reads it back instead of re-classifying — this is what keeps the source
// from getting lost across the locale redirect, in-app navigation, or the
// round trip to Stripe's hosted checkout page and back.
//
// Privacy: the cookie holds nothing but this one short label (e.g. "ig" or
// "direct") — no visitor id, no IP, no fingerprint — and is a browser-session
// cookie only (no maxAge/expires), cleared the moment the tab/browser
// closes. See the Privacy page for the exact disclosure; this is the least
// persistent design that still keeps a single visit's source consistent.
export function resolveSource(req: Request, res: Response, input: SourceInput): TrafficSource {
  const existing = req.cookies?.[SOURCE_COOKIE]
  if (existing && (KNOWN_SOURCES as readonly string[]).includes(existing)) {
    return existing as TrafficSource
  }

  const resolved = classifyCode(input.code) ?? classifyReferrer(input.referrer) ?? 'direct'

  res.cookie(SOURCE_COOKIE, resolved, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
  })
  return resolved
}
