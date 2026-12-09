// Fire-and-forget attribution/analytics events — see server/src/lib/traffic.ts
// and server/src/routes/track.ts for what happens server-side. Never throws,
// never awaited by callers, never blocks navigation or the purchase flow:
// if this fails (network error, ad blocker, whatever), the site behaves
// exactly as if it weren't here.
export type TrackEventType = 'visit' | 'product_view' | 'add_to_cart' | 'checkout_started'

export function track(type: TrackEventType, productId?: string): void {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('s') ?? params.get('utm_source') ?? undefined
  const referrer = document.referrer || undefined

  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ type, productId, code, referrer }),
  }).catch(() => {
    // Analytics must never surface an error to the shopper.
  })
}
