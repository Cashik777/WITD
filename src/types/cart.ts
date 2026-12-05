import type { Currency } from '@/context/CurrencyContext'

export interface CartLine {
  productId: string
  slug: string
  name: string
  image: string
  price: number
  currency: Currency
  // CAD — what this line actually costs at checkout (see
  // server/src/routes/checkout.ts: Stripe only ever charges CAD now).
  // `price`/`currency` above are just the browsing-estimate snapshot.
  cadPrice: number
  size: string
  color: string
  quantity: number
  sku: string
}

export interface CartState {
  lines: CartLine[]
}
