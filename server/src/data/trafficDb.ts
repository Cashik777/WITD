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
  recordEvent(input: { date: string; source: TrafficSource; type: TrafficEventType; productId?: string }): Promise<void>
  recordOrder(input: { date: string; source: TrafficSource; items: OrderItem[]; total: number; currency: string }): Promise<void>
  getSourceSummary(since: string | null): Promise<SourceRow[]>
  getProductSummary(since: string | null): Promise<ProductRow[]>
  ping(): Promise<boolean>
}

class InMemoryTrafficRepository implements TrafficRepository {
  private sourceDaily = new Map<string, SourceRow & { date: string }>()
  private productDaily = new Map<string, ProductRow & { date: string }>()

  async ping(): Promise<boolean> {
    return true
  }

  private sourceRow(date: string, source: TrafficSource) {
    const key = `${date}|${source}`
    let row = this.sourceDaily.get(key)
    if (!row) {
      row = {
        date,
        source,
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

  private productRow(date: string, source: TrafficSource, productId: string) {
    const key = `${date}|${source}|${productId}`
    let row = this.productDaily.get(key)
    if (!row) {
      row = { date, source, productId, productViews: 0, addToCart: 0, orders: 0, revenueCad: 0, revenueUsd: 0, revenueEur: 0 }
      this.productDaily.set(key, row)
    }
    return row
  }

  async recordEvent(input: { date: string; source: TrafficSource; type: TrafficEventType; productId?: string }): Promise<void> {
    const { date, source, type, productId } = input
    const row = this.sourceRow(date, source)
    if (type === 'visit') row.visits += 1
    else if (type === 'product_view') row.productViews += 1
    else if (type === 'add_to_cart') row.addToCart += 1
    else if (type === 'checkout_started') row.checkoutStarted += 1

    if (productId && (type === 'product_view' || type === 'add_to_cart')) {
      const prow = this.productRow(date, source, productId)
      if (type === 'product_view') prow.productViews += 1
      else prow.addToCart += 1
    }
  }

  async recordOrder(input: { date: string; source: TrafficSource; items: OrderItem[]; total: number; currency: string }): Promise<void> {
    const { date, source, items, total, currency } = input
    const row = this.sourceRow(date, source)
    row.orders += 1
    if (currency.toUpperCase() === 'CAD') row.revenueCad += total
    else if (currency.toUpperCase() === 'USD') row.revenueUsd += total
    else if (currency.toUpperCase() === 'EUR') row.revenueEur += total

    for (const item of items) {
      const prow = this.productRow(date, source, item.productId)
      prow.orders += 1
      const lineTotal = item.unitPrice * item.quantity
      if (currency.toUpperCase() === 'CAD') prow.revenueCad += lineTotal
      else if (currency.toUpperCase() === 'USD') prow.revenueUsd += lineTotal
      else if (currency.toUpperCase() === 'EUR') prow.revenueEur += lineTotal
    }
  }

  async getSourceSummary(since: string | null): Promise<SourceRow[]> {
    const totals = new Map<TrafficSource, SourceRow>()
    for (const row of this.sourceDaily.values()) {
      if (since && row.date < since) continue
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

  async getProductSummary(since: string | null): Promise<ProductRow[]> {
    const totals = new Map<string, ProductRow>()
    for (const row of this.productDaily.values()) {
      if (since && row.date < since) continue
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
