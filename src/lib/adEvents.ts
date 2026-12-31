// The one door through which an advertising or analytics service could ever
// hear about shopping on this site: Google Analytics, Meta, TikTok, Snap,
// Pinterest. None is connected and nothing leaves the site through here today.
//
// To connect one, once the owner has an account and visitors are asked for
// consent: load its script only after `allowAdEvents()`, and call
// `connectAdService((event) => ...)` to translate an event into its own words.
// Events carry products and amounts, never a name, an email or quiz answers.
export interface AdEvent {
  // Any other name is something a visitor did (StoreEvent in track.ts), without items or a value.
  name: 'view_item' | 'add_to_cart' | 'begin_checkout' | 'purchase' | (string & {})
  items: { id: string; quantity: number; price: number }[]
  // What the items cost together, in Canadian dollars; for a purchase, what was charged.
  value: number
  currency: 'CAD'
  // The order number of a purchase, for services that count the same event twice.
  id?: string
}

const CONSENT_KEY = 'witd:ad-consent'
const COUNTED_KEY = 'witd:purchase-counted'
const services: ((event: AdEvent) => void)[] = []

export function connectAdService(send: (event: AdEvent) => void) {
  services.push(send)
}

function read(key: string) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function allowAdEvents(allowed: boolean) {
  try {
    if (allowed) window.localStorage.setItem(CONSENT_KEY, 'yes')
    else window.localStorage.removeItem(CONSENT_KEY)
  } catch {
    /* storage blocked: that counts as a no */
  }
}

const total = (items: AdEvent['items']) => Math.round(items.reduce((sum, i) => sum + i.price * i.quantity, 0) * 100) / 100

// The names those services use for what we count under a name of our own.
const THEIR_NAMES: Record<string, string> = {
  quiz_started: 'quiz_start',
  quiz_completed: 'quiz_complete',
  quiz_product_selected: 'quiz_product_click',
}

// What was done, never the detail that goes with it: which idea a quiz ended
// on stays here.
export function adAction(type: string) {
  adEvent(THEIR_NAMES[type] ?? type, [])
}

export function adEvent(name: AdEvent['name'], items: AdEvent['items'], purchase?: { orderNumber: string; total: number }) {
  if (services.length === 0 || read(CONSENT_KEY) !== 'yes') return
  if (purchase) {
    // Reloading the confirmation page is not a second sale.
    if (read(COUNTED_KEY) === purchase.orderNumber) return
    try {
      window.localStorage.setItem(COUNTED_KEY, purchase.orderNumber)
    } catch {
      return
    }
  }
  const event: AdEvent = { name, items, value: purchase?.total ?? total(items), currency: 'CAD', id: purchase?.orderNumber }
  for (const send of services) {
    try {
      send(event)
    } catch {
      // Somebody else's script must never get in the way of a purchase.
    }
  }
}
