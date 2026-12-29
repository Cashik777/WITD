// Fire-and-forget attribution/analytics events — see server/src/lib/traffic.ts
// and server/src/routes/track.ts for what happens server-side. Never throws,
// never awaited by callers, never blocks navigation or the purchase flow:
// if this fails (network error, ad blocker, whatever), the site behaves
// exactly as if it weren't here.
export type TrackEventType = 'visit' | 'product_view' | 'add_to_cart' | 'checkout_started'

// Set once by App.tsx's InternalMarker (visit /?internal=1) — marks this
// browser as ours so the admin Traffic tab can filter it out of "real
// visitor" stats without relying on IP address, which changes per
// device/network and would be unreliable for exactly this.
function isInternalBrowser(): boolean {
  return document.cookie.split('; ').some((c) => c === 'witd_internal=1')
}

// Anything else worth counting (see STORE_EVENTS in
// server/src/data/trafficDb.ts, the list of names the server accepts).
export type StoreEvent =
  | 'view_item_list'
  | 'select_item'
  | 'remove_from_cart'
  | 'view_cart'
  | 'add_to_wishlist'
  | 'remove_from_wishlist'
  | 'search'
  | 'filter_usage'
  | 'quiz_started'
  | 'quiz_completed'
  | 'quiz_product_selected'
  | 'community_interaction'
  | 'newsletter_signup'

// `detail` is one short word from a fixed vocabulary, like "color" or
// "freedom". Never what somebody typed.
export function trackEvent(type: StoreEvent, detail?: string): void {
  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    keepalive: true,
    body: JSON.stringify({ type, detail, internal: isInternalBrowser() || undefined }),
  }).catch(() => {})
}

export function track(type: TrackEventType, productId?: string): void {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('s') ?? params.get('utm_source') ?? undefined
  const referrer = document.referrer || undefined
  const internal = isInternalBrowser() || undefined

  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ type, productId, code, referrer, internal }),
  }).catch(() => {
    // Analytics must never surface an error to the shopper.
  })
}
