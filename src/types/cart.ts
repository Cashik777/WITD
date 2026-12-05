export interface CartLine {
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
