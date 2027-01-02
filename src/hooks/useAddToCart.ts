import { useContext } from 'react'
import { AddToCartContext } from '@/context/CartContext'

// Only the way into the cart. A component that uses this instead of useCart
// isn't drawn again every time something in the cart changes.
export function useAddToCart() {
  const add = useContext(AddToCartContext)
  if (!add) throw new Error('useAddToCart must be used within a CartProvider')
  return add
}
