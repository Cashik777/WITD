export interface CartLine {
  // Stable per-line identity, independent of productId/size/color — used as
  // the React key (see CartDrawer.tsx/CartPage.tsx) so editing a line's
  // size/color (CartItem.tsx's popover) doesn't remount the component and
  // silently close the still-open popover out from under the shopper.
  id: string
  productId: string
  slug: string
  name: string
  image: string
  // CAD — the only currency the storefront charges or displays (see
  // server/src/routes/checkout.ts).
  cadPrice: number
  size: string
  color: string
  quantity: number
  sku: string
}

export interface CartState {
  lines: CartLine[]
}
