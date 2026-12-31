import { adAction } from './adEvents'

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
  | 'community_waitlist_signup'
  | 'share_quiz_result'
  | 'view_artwork'
  | 'flip_product'
  | 'size_guide_open'
  | 'select_color'
  | 'select_size'
  | 'shipping_threshold_reached'
  | 'payment_opened'

// `detail` is one short word from a fixed vocabulary, like "color" or
// "freedom". Never what somebody typed.
export function trackEvent(type: StoreEvent, detail?: string): void {
  adAction(type)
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
  // Only the first call of a visit can have these: the server keeps them for
  // the rest of it (server/src/lib/traffic.ts).
  const tags = Object.fromEntries([...params].filter(([key]) => /^utm_(source|medium|campaign|content|term)$/.test(key)))
  const internal = isInternalBrowser() || undefined

  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ type, productId, code, referrer, internal, ...(Object.keys(tags).length > 0 && { tags }) }),
  }).catch(() => {
    // Analytics must never surface an error to the shopper.
  })
}
