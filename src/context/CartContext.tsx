import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CartLine } from '@/types/cart'
import type { Product } from '@/types/product'
import { useCurrency } from '@/context/CurrencyContext'
import { getProductPrice } from '@/lib/price'
import { useLocale } from '@/hooks/useLocale'
import { localizedProductText } from '@/lib/productText'

const STORAGE_KEY = 'witd:cart'

interface CartContextValue {
  lines: CartLine[]
  isOpen: boolean
  lastAdded: CartLine | null
  openCart: () => void
  closeCart: () => void
  addItem: (product: Product, size: string, color: string, quantity?: number) => void
  removeItem: (productId: string, size: string, color: string) => void
  updateQuantity: (productId: string, size: string, color: string, quantity: number) => void
  clearCart: () => void
  subtotal: number
  // CAD-equivalent subtotal — the number shipping/free-shipping/checkout math
  // should use, since that's what Stripe actually charges (see cadPrice on
  // CartLine). `subtotal` above stays in the browsing currency purely for
  // display of the estimate shoppers saw while adding items.
  cadSubtotal: number
  itemCount: number
}

export const CartContext = createContext<CartContextValue | null>(null)

function loadInitial(): CartLine[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as CartLine[]) : []
  } catch {
    // Cart persistence is a convenience only — corrupt/blocked storage should
    // never crash the storefront, just start from an empty cart.
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { currency, setLocked } = useCurrency()
  const { locale } = useLocale()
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

  // The currency switcher is locked while the cart has anything in it. Each
  // line snapshots its price in whichever currency was active when it was
  // added — letting currency change mid-cart would either need to re-fetch
  // every product to re-price every line, or leave the cart silently mixing
  // CAD and USD amounts into one subtotal. Simplest correct behavior: you
  // can switch currency freely, just not with items already in the cart.
  useEffect(() => {
    setLocked(lines.length > 0)
  }, [lines.length, setLocked])

  const addItem = useCallback((product: Product, size: string, color: string, quantity = 1) => {
    const addedLine: CartLine = {
      productId: product.id,
      slug: product.slug,
      name: localizedProductText(product, locale).name,
      image: product.imagesByColor[color]?.[0] ?? product.images[0],
      price: getProductPrice(product, currency),
      currency,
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
    setLastAdded(addedLine)
    setIsOpen(true)
  }, [currency, locale])

  const removeItem = useCallback((productId: string, size: string, color: string) => {
    setLines((prev) => prev.filter((l) => !(l.productId === productId && l.size === size && l.color === color)))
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

  const clearCart = useCallback(() => setLines([]), [])
  const openCart = useCallback(() => setIsOpen(true), [])
  const closeCart = useCallback(() => {
    setIsOpen(false)
    setLastAdded(null)
  }, [])

  const subtotal = useMemo(() => lines.reduce((sum, l) => sum + l.price * l.quantity, 0), [lines])
  // A cart line persisted in localStorage from before cadPrice existed won't
  // have it — falling back to `price` there is only exact for a CAD-browsing
  // cart, but it's a self-healing gap (every line gets a real cadPrice the
  // next time it's added/updated) and far better than crashing on undefined.
  const cadSubtotal = useMemo(
    () => lines.reduce((sum, l) => sum + (l.cadPrice ?? l.price) * l.quantity, 0),
    [lines]
  )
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
    clearCart,
    subtotal,
    cadSubtotal,
    itemCount,
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
