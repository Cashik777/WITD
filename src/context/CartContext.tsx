import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { CartLine } from '@/types/cart'
import type { Product } from '@/types/product'
import { useLocale } from '@/hooks/useLocale'
import { localizedProductText } from '@/lib/productText'
import { useProducts } from '@/hooks/useProducts'
import { track, trackEvent } from '@/lib/track'
import { adEvent } from '@/lib/adEvents'
import { amountToFreeShipping } from '@/lib/store'

// Only tells cart lines apart. randomUUID is missing on iPhones before iOS 15.4
// and on any page opened without https.
function newLineId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

const STORAGE_KEY = 'witd:cart'

interface CartContextValue {
  lines: CartLine[]
  isOpen: boolean
  lastAdded: CartLine | null
  openCart: () => void
  closeCart: () => void
  // Opens the cart drawer unless `open` is false (Buy Now goes straight on to
  // checkout, where a drawer on top would only be in the way).
  addItem: (product: Product, size: string, color: string, quantity?: number, open?: boolean) => void
  removeItem: (productId: string, size: string, color: string) => void
  updateQuantity: (productId: string, size: string, color: string, quantity: number) => void
  updateVariant: (
    productId: string,
    oldSize: string,
    oldColor: string,
    newSize: string,
    newColor: string,
    newImage?: string
  ) => void
  clearCart: () => void
  subtotal: number
  itemCount: number
}

export const CartContext = createContext<CartContextValue | null>(null)
export const AddToCartContext = createContext<CartContextValue['addItem'] | null>(null)

function loadInitial(): CartLine[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const lines = JSON.parse(raw) as CartLine[]
    // Backfills `id` for a cart saved before that field existed — every line
    // needs a stable key (see CartLine's own comment) even on a first load
    // right after this shipped.
    return lines.map((l) => ({ ...l, id: l.id ?? newLineId() }))
  } catch {
    // Cart persistence is a convenience only — corrupt/blocked storage should
    // never crash the storefront, just start from an empty cart.
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { locale } = useLocale()
  const { getProductById } = useProducts()
  const [lines, setLines] = useState<CartLine[]>(loadInitial)
  const [isOpen, setIsOpen] = useState(false)
  const [lastAdded, setLastAdded] = useState<CartLine | null>(null)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines))
    } catch {
      /* ignore — see note in loadInitial */
    }
  }, [lines])

  // The same cart in every open tab. `storage` fires only in the other tabs. A
  // tab the browser had put to sleep misses it, so it also looks again when it
  // comes back into view.
  useEffect(() => {
    const reread = () =>
      setLines((mine) => {
        const saved = loadInitial()
        return JSON.stringify(saved) === JSON.stringify(mine) ? mine : saved
      })
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) reread()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') reread()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const addItem = useCallback((product: Product, size: string, color: string, quantity = 1, open = true) => {
    const addedLine: CartLine = {
      id: newLineId(),
      productId: product.id,
      slug: product.slug,
      name: localizedProductText(product, locale).name,
      image: product.imagesByColor[color]?.[0] ?? product.images[0],
      cadPrice: product.price,
      size,
      color,
      quantity,
      sku: product.sku,
    }
    setLines((prev) => {
      const existing = prev.find(
        (l) => l.productId === product.id && l.size === size && l.color === color
      )
      if (existing) {
        return prev.map((l) =>
          l === existing ? { ...l, quantity: l.quantity + quantity } : l
        )
      }
      return [...prev, addedLine]
    })
    if (open) {
      setLastAdded(addedLine)
      setIsOpen(true)
    }
    track('add_to_cart', product.id)
    adEvent('add_to_cart', [{ id: product.id, quantity, price: product.price }])
  }, [locale])

  const removeItem = useCallback((productId: string, size: string, color: string) => {
    setLines((prev) => prev.filter((l) => !(l.productId === productId && l.size === size && l.color === color)))
    trackEvent('remove_from_cart')
  }, [])

  const updateQuantity = useCallback((productId: string, size: string, color: string, quantity: number) => {
    setLines((prev) =>
      prev
        .map((l) =>
          l.productId === productId && l.size === size && l.color === color ? { ...l, quantity } : l
        )
        .filter((l) => l.quantity > 0)
    )
  }, [])

  // Changes an existing line's size/color in place (the cart drawer/page's
  // "edit" popover — see CartItem.tsx) rather than removing and re-adding,
  // so quantity and position survive the edit. If the new size+color
  // combination already exists as a separate line (e.g. the shopper had
  // both in their cart already), the edited line's quantity merges into
  // that one instead of creating a duplicate — the same "one line per
  // variant" invariant addItem keeps. `newImage` is optional and caller-
  // supplied rather than looked up here via getProductById, because that
  // lookup only searches the publicly-listed catalog — an unlisted
  // early-access product (see models/Product.ts) needs its caller (which
  // already has the product via a direct fetch) to pass the right image.
  const updateVariant = useCallback(
    (productId: string, oldSize: string, oldColor: string, newSize: string, newColor: string, newImage?: string) => {
      if (oldSize === newSize && oldColor === newColor) return
      // Keeps the drawer's "Added: ..." note in step with the edited line.
      setLastAdded((a) =>
        a && a.productId === productId && a.size === oldSize && a.color === oldColor
          ? { ...a, size: newSize, color: newColor }
          : a
      )
      setLines((prev) => {
        const target = prev.find((l) => l.productId === productId && l.size === oldSize && l.color === oldColor)
        if (!target) return prev
        const mergeInto = prev.find(
          (l) => l !== target && l.productId === productId && l.size === newSize && l.color === newColor
        )
        if (mergeInto) {
          return prev.filter((l) => l !== target).map((l) => (l === mergeInto ? { ...l, quantity: l.quantity + target.quantity } : l))
        }
        return prev.map((l) => (l === target ? { ...l, size: newSize, color: newColor, image: newImage ?? target.image } : l))
      })
    },
    []
  )

  const clearCart = useCallback(() => setLines([]), [])
  const openCart = useCallback(() => {
    setIsOpen(true)
    trackEvent('view_cart', 'drawer')
  }, [])
  const closeCart = useCallback(() => {
    setIsOpen(false)
    setLastAdded(null)
  }, [])

  // Read the price fresh from the live catalog rather than trusting the
  // line's own cadPrice snapshot — it could be stale if the product's price
  // changed since it was added. Only falls back to the snapshot if the
  // product can't be found at all, e.g. it was deleted from the catalog.
  const subtotal = useMemo(
    () => lines.reduce((sum, l) => sum + (getProductById(l.productId)?.price ?? l.cadPrice) * l.quantity, 0),
    [lines, getProductById]
  )
  const unlocked = subtotal > 0 && amountToFreeShipping(subtotal) === 0
  const wasUnlocked = useRef(unlocked)
  useEffect(() => {
    if (unlocked && !wasUnlocked.current) trackEvent('shipping_threshold_reached')
    wasUnlocked.current = unlocked
  }, [unlocked])
  const itemCount = useMemo(() => lines.reduce((sum, l) => sum + l.quantity, 0), [lines])

  const value: CartContextValue = {
    lines,
    isOpen,
    lastAdded,
    openCart,
    closeCart,
    addItem,
    removeItem,
    updateQuantity,
    updateVariant,
    clearCart,
    subtotal,
    itemCount,
  }

  return (
    <AddToCartContext.Provider value={addItem}>
      <CartContext.Provider value={value}>{children}</CartContext.Provider>
    </AddToCartContext.Provider>
  )
}
