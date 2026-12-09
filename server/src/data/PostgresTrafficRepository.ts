import type pg from 'pg'
import { getPool } from '../lib/pgPool.js'
import type { TrafficRepository, TrafficEventType, SourceRow, ProductRow } from './trafficDb.js'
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
    this.ready = this.pool.query(CREATE_TABLE_SQL).then(() => undefined)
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

  async recordEvent(input: { date: string; source: TrafficSource; type: TrafficEventType; productId?: string }): Promise<void> {
    await this.ready
    const { date, source, type, productId } = input
    const column = COLUMN_BY_TYPE[type]

    await this.pool.query(
      `INSERT INTO traffic_source_daily (date, source, ${column})
       VALUES ($1, $2, 1)
       ON CONFLICT (date, source) DO UPDATE SET ${column} = traffic_source_daily.${column} + 1`,
      [date, source]
    )

    if (productId && (type === 'product_view' || type === 'add_to_cart')) {
      await this.pool.query(
        `INSERT INTO traffic_product_daily (date, source, product_id, ${column})
         VALUES ($1, $2, $3, 1)
         ON CONFLICT (date, source, product_id) DO UPDATE SET ${column} = traffic_product_daily.${column} + 1`,
        [date, source, productId]
      )
    }
  }

  async recordOrder(input: { date: string; source: TrafficSource; items: OrderItem[]; total: number; currency: string }): Promise<void> {
    await this.ready
    const { date, source, items, total, currency } = input
    const revenueColumn = REVENUE_COLUMN[currency.toUpperCase()] ?? null

    await this.pool.query(
      `INSERT INTO traffic_source_daily (date, source, orders${revenueColumn ? `, ${revenueColumn}` : ''})
       VALUES ($1, $2, 1${revenueColumn ? ', $3' : ''})
       ON CONFLICT (date, source) DO UPDATE SET
         orders = traffic_source_daily.orders + 1
         ${revenueColumn ? `, ${revenueColumn} = traffic_source_daily.${revenueColumn} + $3` : ''}`,
      revenueColumn ? [date, source, total] : [date, source]
    )

    for (const item of items) {
      const lineTotal = item.unitPrice * item.quantity
      await this.pool.query(
        `INSERT INTO traffic_product_daily (date, source, product_id, orders${revenueColumn ? `, ${revenueColumn}` : ''})
         VALUES ($1, $2, $3, 1${revenueColumn ? ', $4' : ''})
         ON CONFLICT (date, source, product_id) DO UPDATE SET
           orders = traffic_product_daily.orders + 1
           ${revenueColumn ? `, ${revenueColumn} = traffic_product_daily.${revenueColumn} + $4` : ''}`,
        revenueColumn ? [date, source, item.productId, lineTotal] : [date, source, item.productId]
      )
    }
  }

  async getSourceSummary(since: string | null): Promise<SourceRow[]> {
    await this.ready
    const { rows } = await this.pool.query(
      since
        ? `SELECT source,
             SUM(visits)::int AS visits, SUM(product_views)::int AS product_views,
             SUM(add_to_cart)::int AS add_to_cart, SUM(checkout_started)::int AS checkout_started,
             SUM(orders)::int AS orders, SUM(revenue_cad) AS revenue_cad,
             SUM(revenue_usd) AS revenue_usd, SUM(revenue_eur) AS revenue_eur
           FROM traffic_source_daily WHERE date >= $1 GROUP BY source ORDER BY visits DESC`
        : `SELECT source,
             SUM(visits)::int AS visits, SUM(product_views)::int AS product_views,
             SUM(add_to_cart)::int AS add_to_cart, SUM(checkout_started)::int AS checkout_started,
             SUM(orders)::int AS orders, SUM(revenue_cad) AS revenue_cad,
             SUM(revenue_usd) AS revenue_usd, SUM(revenue_eur) AS revenue_eur
           FROM traffic_source_daily GROUP BY source ORDER BY visits DESC`,
      since ? [since] : []
    )
    return rows.map(rowToSourceRow)
  }

  async getProductSummary(since: string | null): Promise<ProductRow[]> {
    await this.ready
    const { rows } = await this.pool.query(
      since
        ? `SELECT product_id, source,
             SUM(product_views)::int AS product_views, SUM(add_to_cart)::int AS add_to_cart,
             SUM(orders)::int AS orders, SUM(revenue_cad) AS revenue_cad,
             SUM(revenue_usd) AS revenue_usd, SUM(revenue_eur) AS revenue_eur
           FROM traffic_product_daily WHERE date >= $1 GROUP BY product_id, source ORDER BY product_views DESC`
        : `SELECT product_id, source,
             SUM(product_views)::int AS product_views, SUM(add_to_cart)::int AS add_to_cart,
             SUM(orders)::int AS orders, SUM(revenue_cad) AS revenue_cad,
             SUM(revenue_usd) AS revenue_usd, SUM(revenue_eur) AS revenue_eur
           FROM traffic_product_daily GROUP BY product_id, source ORDER BY product_views DESC`,
      since ? [since] : []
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
