import type pg from 'pg'
import { getPool } from '../lib/pgPool.js'
import type { TrafficRepository, TrafficEventType, SourceRow, ProductRow, StoreEvent, EventRow } from './trafficDb.js'
import type { TrafficSource } from '../lib/traffic.js'
import type { OrderItem } from '../models/Order.js'

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS traffic_source_daily (
    date DATE NOT NULL,
    source TEXT NOT NULL,
    visits INTEGER NOT NULL DEFAULT 0,
    product_views INTEGER NOT NULL DEFAULT 0,
    add_to_cart INTEGER NOT NULL DEFAULT 0,
    checkout_started INTEGER NOT NULL DEFAULT 0,
    orders INTEGER NOT NULL DEFAULT 0,
    revenue_cad NUMERIC NOT NULL DEFAULT 0,
    revenue_usd NUMERIC NOT NULL DEFAULT 0,
    revenue_eur NUMERIC NOT NULL DEFAULT 0,
    PRIMARY KEY (date, source)
  );
  CREATE TABLE IF NOT EXISTS traffic_product_daily (
    date DATE NOT NULL,
    source TEXT NOT NULL,
    product_id TEXT NOT NULL,
    product_views INTEGER NOT NULL DEFAULT 0,
    add_to_cart INTEGER NOT NULL DEFAULT 0,
    orders INTEGER NOT NULL DEFAULT 0,
    revenue_cad NUMERIC NOT NULL DEFAULT 0,
    revenue_usd NUMERIC NOT NULL DEFAULT 0,
    revenue_eur NUMERIC NOT NULL DEFAULT 0,
    PRIMARY KEY (date, source, product_id)
  );
`

// is_internal added after both tables already existed in production —
// widening each primary key to include it is safe here specifically because
// every existing row is implicitly is_internal=false already, so it can't
// collide with anything. Lets a browser marked via /?internal=1 (see
// src/App.tsx) accumulate into its own counters instead of mixing into real
// visitor numbers, without losing any history.
const MIGRATE_SQL = `
  ALTER TABLE traffic_source_daily ADD COLUMN IF NOT EXISTS is_internal BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE traffic_product_daily ADD COLUMN IF NOT EXISTS is_internal BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE traffic_source_daily DROP CONSTRAINT IF EXISTS traffic_source_daily_pkey;
  ALTER TABLE traffic_source_daily ADD PRIMARY KEY (date, source, is_internal);
  ALTER TABLE traffic_product_daily DROP CONSTRAINT IF EXISTS traffic_product_daily_pkey;
  ALTER TABLE traffic_product_daily ADD PRIMARY KEY (date, source, product_id, is_internal);
`

const CREATE_EVENTS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS traffic_event_daily (
    date DATE NOT NULL,
    event TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    is_internal BOOLEAN NOT NULL DEFAULT false,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date, event, detail, is_internal)
  );
`

// Only ever stores aggregate counters keyed by (date, source[, product]) —
// never a per-visit/per-visitor row, never an IP address, never any kind of
// visitor identifier. See lib/traffic.ts and the Privacy page for the full
// reasoning; this table being structurally incapable of identifying a
// person is the point, not an afterthought.
export class PostgresTrafficRepository implements TrafficRepository {
  private pool: pg.Pool
  private ready: Promise<void>

  constructor() {
    this.pool = getPool()
    this.ready = this.pool
      .query(CREATE_TABLE_SQL)
      .then(() => this.pool.query(MIGRATE_SQL))
      .then(() => this.pool.query(CREATE_EVENTS_TABLE_SQL))
      .then(() => undefined)
  }

  async recordStoreEvent(input: { date: string; event: StoreEvent; detail: string; internal?: boolean }): Promise<void> {
    await this.ready
    await this.pool.query(
      `INSERT INTO traffic_event_daily (date, event, detail, is_internal, count)
       VALUES ($1, $2, $3, $4, 1)
       ON CONFLICT (date, event, detail, is_internal) DO UPDATE SET count = traffic_event_daily.count + 1`,
      [input.date, input.event, input.detail, input.internal ?? false]
    )
  }

  async getEventSummary(since: string | null, excludeInternal = true): Promise<EventRow[]> {
    await this.ready
    const { rows } = await this.pool.query(
      `SELECT event, detail, SUM(count)::int AS count FROM traffic_event_daily
       WHERE ($1::date IS NULL OR date >= $1::date) AND ($2::boolean = false OR is_internal = false)
       GROUP BY event, detail ORDER BY count DESC`,
      [since, excludeInternal]
    )
    return rows.map((r) => ({ event: r.event as string, detail: r.detail as string, count: r.count as number }))
  }

  async ping(): Promise<boolean> {
    try {
      await this.ready
      await this.pool.query('SELECT 1')
      return true
    } catch {
      return false
    }
  }

  async recordEvent(input: {
    date: string
    source: TrafficSource
    type: TrafficEventType
    productId?: string
    internal?: boolean
  }): Promise<void> {
    await this.ready
    const { date, source, type, productId, internal = false } = input
    const column = COLUMN_BY_TYPE[type]

    await this.pool.query(
      `INSERT INTO traffic_source_daily (date, source, is_internal, ${column})
       VALUES ($1, $2, $3, 1)
       ON CONFLICT (date, source, is_internal) DO UPDATE SET ${column} = traffic_source_daily.${column} + 1`,
      [date, source, internal]
    )

    if (productId && (type === 'product_view' || type === 'add_to_cart')) {
      await this.pool.query(
        `INSERT INTO traffic_product_daily (date, source, product_id, is_internal, ${column})
         VALUES ($1, $2, $3, $4, 1)
         ON CONFLICT (date, source, product_id, is_internal) DO UPDATE SET ${column} = traffic_product_daily.${column} + 1`,
        [date, source, productId, internal]
      )
    }
  }

  async recordOrder(input: { date: string; source: TrafficSource; items: OrderItem[]; total: number; currency: string }): Promise<void> {
    await this.ready
    const { date, source, items, total, currency } = input
    const revenueColumn = REVENUE_COLUMN[currency.toUpperCase()] ?? null

    // Orders are never internal (we never place a real paid order ourselves
    // to test — see the Testing-the-user's-own-application exception) — the
    // is_internal column here is always false, just needed to match the
    // now-wider primary key.
    await this.pool.query(
      `INSERT INTO traffic_source_daily (date, source, is_internal, orders${revenueColumn ? `, ${revenueColumn}` : ''})
       VALUES ($1, $2, false, 1${revenueColumn ? ', $3' : ''})
       ON CONFLICT (date, source, is_internal) DO UPDATE SET
         orders = traffic_source_daily.orders + 1
         ${revenueColumn ? `, ${revenueColumn} = traffic_source_daily.${revenueColumn} + $3` : ''}`,
      revenueColumn ? [date, source, total] : [date, source]
    )

    for (const item of items) {
      const lineTotal = item.unitPrice * item.quantity
      await this.pool.query(
        `INSERT INTO traffic_product_daily (date, source, product_id, is_internal, orders${revenueColumn ? `, ${revenueColumn}` : ''})
         VALUES ($1, $2, $3, false, 1${revenueColumn ? ', $4' : ''})
         ON CONFLICT (date, source, product_id, is_internal) DO UPDATE SET
           orders = traffic_product_daily.orders + 1
           ${revenueColumn ? `, ${revenueColumn} = traffic_product_daily.${revenueColumn} + $4` : ''}`,
        revenueColumn ? [date, source, item.productId, lineTotal] : [date, source, item.productId]
      )
    }
  }

  async getSourceSummary(since: string | null, excludeInternal = true): Promise<SourceRow[]> {
    await this.ready
    const conditions: string[] = []
    const params: unknown[] = []
    if (since) {
      params.push(since)
      conditions.push(`date >= $${params.length}`)
    }
    if (excludeInternal) conditions.push('is_internal = false')
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

    const { rows } = await this.pool.query(
      `SELECT source,
         SUM(visits)::int AS visits, SUM(product_views)::int AS product_views,
         SUM(add_to_cart)::int AS add_to_cart, SUM(checkout_started)::int AS checkout_started,
         SUM(orders)::int AS orders, SUM(revenue_cad) AS revenue_cad,
         SUM(revenue_usd) AS revenue_usd, SUM(revenue_eur) AS revenue_eur
       FROM traffic_source_daily ${where} GROUP BY source ORDER BY visits DESC`,
      params
    )
    return rows.map(rowToSourceRow)
  }

  async getProductSummary(since: string | null, excludeInternal = true): Promise<ProductRow[]> {
    await this.ready
    const conditions: string[] = []
    const params: unknown[] = []
    if (since) {
      params.push(since)
      conditions.push(`date >= $${params.length}`)
    }
    if (excludeInternal) conditions.push('is_internal = false')
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

    const { rows } = await this.pool.query(
      `SELECT product_id, source,
         SUM(product_views)::int AS product_views, SUM(add_to_cart)::int AS add_to_cart,
         SUM(orders)::int AS orders, SUM(revenue_cad) AS revenue_cad,
         SUM(revenue_usd) AS revenue_usd, SUM(revenue_eur) AS revenue_eur
       FROM traffic_product_daily ${where} GROUP BY product_id, source ORDER BY product_views DESC`,
      params
    )
    return rows.map(rowToProductRow)
  }
}

const COLUMN_BY_TYPE: Record<TrafficEventType, string> = {
  visit: 'visits',
  product_view: 'product_views',
  add_to_cart: 'add_to_cart',
  checkout_started: 'checkout_started',
}

// Deliberately not combined into one number — see CLAUDE.md-style
// instruction this feature was built against: revenue in different
// currencies must never be summed together into a single figure.
const REVENUE_COLUMN: Record<string, string> = {
  CAD: 'revenue_cad',
  USD: 'revenue_usd',
  EUR: 'revenue_eur',
}

function rowToSourceRow(row: Record<string, unknown>): SourceRow {
  return {
    source: row.source as TrafficSource,
    visits: Number(row.visits),
    productViews: Number(row.product_views),
    addToCart: Number(row.add_to_cart),
    checkoutStarted: Number(row.checkout_started),
    orders: Number(row.orders),
    revenueCad: Number(row.revenue_cad),
    revenueUsd: Number(row.revenue_usd),
    revenueEur: Number(row.revenue_eur),
  }
}

function rowToProductRow(row: Record<string, unknown>): ProductRow {
  return {
    productId: row.product_id as string,
    source: row.source as TrafficSource,
    productViews: Number(row.product_views),
    addToCart: Number(row.add_to_cart),
    orders: Number(row.orders),
    revenueCad: Number(row.revenue_cad),
    revenueUsd: Number(row.revenue_usd),
    revenueEur: Number(row.revenue_eur),
  }
}
