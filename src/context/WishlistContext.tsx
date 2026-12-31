import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useCustomerAuth } from '@/hooks/useCustomerAuth'
import { trackEvent } from '@/lib/track'

export interface WishlistItem {
  productId: string
  color: string | null
}

interface WishlistValue {
  items: WishlistItem[]
  has: (productId: string) => boolean
  toggle: (productId: string, color: string | null) => void
  remove: (productId: string) => void
}

const ITEMS_KEY = 'witd:wishlist'
// Present while the list in this browser is a copy of a signed-in account's.
// Without it, a piece removed on another device would come back from here on
// every visit, and the next person to sign in would inherit the list.
const MIRROR_KEY = 'witd:wishlist-account'

const WishlistContext = createContext<WishlistValue | null>(null)

function readItems(): WishlistItem[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ITEMS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((i) => typeof i?.productId === 'string') : []
  } catch {
    return []
  }
}

function store(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    /* blocked storage: the list still works until the tab is closed */
  }
}

function isMirror(): boolean {
  try {
    return window.localStorage.getItem(MIRROR_KEY) === '1'
  } catch {
    return false
  }
}

async function send(path: string, method: string, items?: WishlistItem[]): Promise<WishlistItem[] | null> {
  try {
    const res = await fetch(path, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: items && JSON.stringify({ items }),
    })
    return res.ok ? (await res.json()).items : null
  } catch {
    return null
  }
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { email, loading } = useCustomerAuth()
  const [items, setItems] = useState<WishlistItem[]>(readItems)
  const itemsRef = useRef(items)

  const commit = useCallback((next: WishlistItem[]) => {
    itemsRef.current = next
    setItems(next)
    store(ITEMS_KEY, JSON.stringify(next))
  }, [])

  // The same list in every open tab, like the cart.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== ITEMS_KEY && e.key !== null) return
      itemsRef.current = readItems()
      setItems(itemsRef.current)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (loading) return
    if (!email) {
      // Signed out: the account keeps its list, this browser lets go of it.
      if (isMirror()) {
        store(MIRROR_KEY, null)
        commit([])
      }
      return
    }
    let cancelled = false
    const before = itemsRef.current
    const request = isMirror()
      ? send('/api/account/wishlist', 'GET')
      : send('/api/account/wishlist/merge', 'POST', before)
    request.then((fromAccount) => {
      if (cancelled || !fromAccount) return
      store(MIRROR_KEY, '1')
      // Someone quick may have tapped a heart while this was in flight: that
      // newer list is already on its way to the account, so leave it alone.
      if (itemsRef.current === before) commit(fromAccount)
    })
    return () => {
      cancelled = true
    }
  }, [email, loading, commit])

  const change = useCallback(
    (next: WishlistItem[]) => {
      commit(next)
      if (email) void send('/api/account/wishlist', 'PUT', next)
    },
    [commit, email]
  )

  const value = useMemo<WishlistValue>(() => {
    const has = (productId: string) => items.some((i) => i.productId === productId)
    const remove = (productId: string) => change(itemsRef.current.filter((i) => i.productId !== productId))
    return {
      items,
      has,
      remove,
      toggle: (productId, color) => {
        if (has(productId)) {
          remove(productId)
          trackEvent('remove_from_wishlist')
        } else {
          change([{ productId, color }, ...itemsRef.current])
          trackEvent('add_to_wishlist')
        }
      },
    }
  }, [items, change])

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWishlist(): WishlistValue {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider')
  return ctx
}
