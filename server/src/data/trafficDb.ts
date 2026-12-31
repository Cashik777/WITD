import type { TrafficSource } from '../lib/traffic.js'
import type { OrderItem } from '../models/Order.js'
import { PostgresTrafficRepository } from './PostgresTrafficRepository.js'

// ---------------------------------------------------------------------------
// TRAFFIC / ATTRIBUTION REPOSITORY ABSTRACTION
//
// Mirrors data/db.ts (orders) and data/productsDb.ts: routes never talk to
// Postgres directly. Only ever stores aggregate counters keyed by
// (date, source[, product]) — never a per-visit row, never an IP, never any
// visitor identifier. See lib/traffic.ts for the attribution logic this
// repository is fed by.
// ---------------------------------------------------------------------------

export type TrafficEventType = 'visit' | 'product_view' | 'add_to_cart' | 'checkout_started'

// Everything else worth counting. Kept in its own table as
// (day, event, detail) totals: like the rest of this file, no visitor id, no
// IP, nothing that could be tied back to one person.
export const STORE_EVENTS = [
  'view_item_list',
  'select_item',
  'remove_from_cart',
  'view_cart',
  'add_to_wishlist',
  'remove_from_wishlist',
  'search',
  'filter_usage',
  'quiz_started',
  'quiz_completed',
  'quiz_product_selected',
  'community_interaction',
  'newsletter_signup',
  'community_waitlist_signup',
  'share_quiz_result',
  'view_artwork',
  'flip_product',
  'size_guide_open',
  'select_color',
  'select_size',
  'shipping_threshold_reached',
  'payment_opened',
] as const
export type StoreEvent = (typeof STORE_EVENTS)[number]

export interface EventRow {
  event: string
  detail: string
  count: number
}

export interface SourceRow {
  source: TrafficSource
  visits: number
  productViews: number
  addToCart: number
  checkoutStarted: number
  orders: number
  revenueCad: number
  revenueUsd: number
  revenueEur: number
}

export interface ProductRow {
  productId: string
  source: TrafficSource
  productViews: number
  addToCart: number
  orders: number
  revenueCad: number
  revenueUsd: number
  revenueEur: number
}

export interface TrafficRepository {
  recordEvent(input: {
    date: string
    source: TrafficSource
    type: TrafficEventType
    productId?: string
    internal?: boolean
  }): Promise<void>
  recordOrder(input: { date: string; source: TrafficSource; items: OrderItem[]; total: number; currency: string }): Promise<void>
  // excludeInternal defaults to true at the call site (admin.ts) — the
  // common case is "clean" stats; pass false to see everything, including
  // traffic from a browser marked via /?internal=1 (see src/App.tsx).
  getSourceSummary(since: string | null, excludeInternal?: boolean): Promise<SourceRow[]>
  getProductSummary(since: string | null, excludeInternal?: boolean): Promise<ProductRow[]>
  recordStoreEvent(input: { date: string; event: StoreEvent; detail: string; internal?: boolean }): Promise<void>
  getEventSummary(since: string | null, excludeInternal?: boolean): Promise<EventRow[]>
  ping(): Promise<boolean>
}

class InMemoryTrafficRepository implements TrafficRepository {
  private sourceDaily = new Map<string, SourceRow & { date: string; internal: boolean }>()
  private productDaily = new Map<string, ProductRow & { date: string; internal: boolean }>()

  async ping(): Promise<boolean> {
    return true
  }

  private eventDaily = new Map<string, EventRow & { date: string; internal: boolean }>()

  async recordStoreEvent(input: { date: string; event: StoreEvent; detail: string; internal?: boolean }): Promise<void> {
    const { date, event, detail, internal = false } = input
    const key = `${date}|${event}|${detail}|${internal}`
    const row = this.eventDaily.get(key) ?? { date, event, detail, internal, count: 0 }
    row.count += 1
    this.eventDaily.set(key, row)
  }

  async getEventSummary(since: string | null, excludeInternal = true): Promise<EventRow[]> {
    const totals = new Map<string, EventRow>()
    for (const row of this.eventDaily.values()) {
      if ((since && row.date < since) || (excludeInternal && row.internal)) continue
      const key = `${row.event}|${row.detail}`
      const total = totals.get(key) ?? { event: row.event, detail: row.detail, count: 0 }
      total.count += row.count
      totals.set(key, total)
    }
    return [...totals.values()].sort((a, b) => b.count - a.count)
  }

  private sourceRow(date: string, source: TrafficSource, internal: boolean) {
    const key = `${date}|${source}|${internal}`
    let row = this.sourceDaily.get(key)
    if (!row) {
      row = {
        date,
        source,
        internal,
        visits: 0,
        productViews: 0,
        addToCart: 0,
        checkoutStarted: 0,
        orders: 0,
        revenueCad: 0,
        revenueUsd: 0,
        revenueEur: 0,
      }
      this.sourceDaily.set(key, row)
    }
    return row
  }

  private productRow(date: string, source: TrafficSource, productId: string, internal: boolean) {
    const key = `${date}|${source}|${productId}|${internal}`
    let row = this.productDaily.get(key)
    if (!row) {
      row = {
        date,
        source,
        productId,
        internal,
        productViews: 0,
        addToCart: 0,
        orders: 0,
        revenueCad: 0,
        revenueUsd: 0,
        revenueEur: 0,
      }
      this.productDaily.set(key, row)
    }
    return row
  }

  async recordEvent(input: {
    date: string
    source: TrafficSource
    type: TrafficEventType
    productId?: string
    internal?: boolean
  }): Promise<void> {
    const { date, source, type, productId, internal = false } = input
    const row = this.sourceRow(date, source, internal)
    if (type === 'visit') row.visits += 1
    else if (type === 'product_view') row.productViews += 1
    else if (type === 'add_to_cart') row.addToCart += 1
    else if (type === 'checkout_started') row.checkoutStarted += 1

    if (productId && (type === 'product_view' || type === 'add_to_cart')) {
      const prow = this.productRow(date, source, productId, internal)
      if (type === 'product_view') prow.productViews += 1
      else prow.addToCart += 1
    }
  }

  async recordOrder(input: { date: string; source: TrafficSource; items: OrderItem[]; total: number; currency: string }): Promise<void> {
    const { date, source, items, total, currency } = input
    const row = this.sourceRow(date, source, false)
    row.orders += 1
    if (currency.toUpperCase() === 'CAD') row.revenueCad += total
    else if (currency.toUpperCase() === 'USD') row.revenueUsd += total
    else if (currency.toUpperCase() === 'EUR') row.revenueEur += total

    for (const item of items) {
      const prow = this.productRow(date, source, item.productId, false)
      prow.orders += 1
      const lineTotal = item.unitPrice * item.quantity
      if (currency.toUpperCase() === 'CAD') prow.revenueCad += lineTotal
      else if (currency.toUpperCase() === 'USD') prow.revenueUsd += lineTotal
      else if (currency.toUpperCase() === 'EUR') prow.revenueEur += lineTotal
    }
  }

  async getSourceSummary(since: string | null, excludeInternal = true): Promise<SourceRow[]> {
    const totals = new Map<TrafficSource, SourceRow>()
    for (const row of this.sourceDaily.values()) {
      if (since && row.date < since) continue
      if (excludeInternal && row.internal) continue
      const existing = totals.get(row.source) ?? {
        source: row.source,
        visits: 0,
        productViews: 0,
        addToCart: 0,
        checkoutStarted: 0,
        orders: 0,
        revenueCad: 0,
        revenueUsd: 0,
        revenueEur: 0,
      }
      existing.visits += row.visits
      existing.productViews += row.productViews
      existing.addToCart += row.addToCart
      existing.checkoutStarted += row.checkoutStarted
      existing.orders += row.orders
      existing.revenueCad += row.revenueCad
      existing.revenueUsd += row.revenueUsd
      existing.revenueEur += row.revenueEur
      totals.set(row.source, existing)
    }
    return [...totals.values()].sort((a, b) => b.visits - a.visits)
  }

  async getProductSummary(since: string | null, excludeInternal = true): Promise<ProductRow[]> {
    const totals = new Map<string, ProductRow>()
    for (const row of this.productDaily.values()) {
      if (since && row.date < since) continue
      if (excludeInternal && row.internal) continue
      const key = `${row.source}|${row.productId}`
      const existing = totals.get(key) ?? {
        productId: row.productId,
        source: row.source,
        productViews: 0,
        addToCart: 0,
        orders: 0,
        revenueCad: 0,
        revenueUsd: 0,
        revenueEur: 0,
      }
      existing.productViews += row.productViews
      existing.addToCart += row.addToCart
      existing.orders += row.orders
      existing.revenueCad += row.revenueCad
      existing.revenueUsd += row.revenueUsd
      existing.revenueEur += row.revenueEur
      totals.set(key, existing)
    }
    return [...totals.values()].sort((a, b) => b.productViews - a.productViews)
  }
}

// Same boot-safety reasoning as data/db.ts: this selection must stay fully
// synchronous (no top-level await) — constructing PostgresTrafficRepository
// is cheap, the real connection only happens lazily on first query.
function createTrafficRepository(): TrafficRepository {
  if (process.env.DATABASE_URL) {
    return new PostgresTrafficRepository()
  }
  return new InMemoryTrafficRepository()
}

export const trafficRepository: TrafficRepository = createTrafficRepository()
