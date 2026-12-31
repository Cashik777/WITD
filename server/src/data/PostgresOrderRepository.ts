import type pg from 'pg'
import { getPool } from '../lib/pgPool.js'
import type { Order } from '../models/Order.js'
import type { OrderRepository } from './db.js'

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    stripe_session_id TEXT UNIQUE NOT NULL,
    payment_status TEXT NOT NULL,
    fulfillment_status TEXT NOT NULL,
    customer_email TEXT,
    items JSONB NOT NULL,
    subtotal NUMERIC NOT NULL,
    shipping NUMERIC NOT NULL,
    tax NUMERIC NOT NULL,
    total NUMERIC NOT NULL,
    currency TEXT NOT NULL,
    shipping_address JSONB,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    fulfillment_provider TEXT,
    fulfillment_order_id TEXT,
    tracking_number TEXT
  );
`

// Additive migrations for columns introduced after the table already existed
// in production — ADD COLUMN IF NOT EXISTS is safe to re-run and never
// touches existing rows/data.
const MIGRATE_SQL = `
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_number TEXT;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS discord_verified_at TIMESTAMPTZ;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS discord_user_id TEXT;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount NUMERIC NOT NULL DEFAULT 0;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code TEXT;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_url TEXT;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS locale TEXT NOT NULL DEFAULT 'en';
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'direct';
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS secondary_coupon_code TEXT;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS duplicate_payment_intent_ids TEXT[] NOT NULL DEFAULT '{}';
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS campaign JSONB;
  CREATE INDEX IF NOT EXISTS idx_orders_payment_intent_id ON orders(stripe_payment_intent_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_number ON orders(order_number);
`

function rowToOrder(row: Record<string, unknown>): Order {
  return {
    id: row.id as string,
    orderNumber: row.order_number as string,
    stripeSessionId: row.stripe_session_id as string,
    stripePaymentIntentId: (row.stripe_payment_intent_id as string | null) ?? null,
    paymentStatus: row.payment_status as Order['paymentStatus'],
    fulfillmentStatus: row.fulfillment_status as Order['fulfillmentStatus'],
    locale: (row.locale as Order['locale'] | null) ?? 'en',
    customer: { email: (row.customer_email as string | null) ?? undefined },
    items: row.items as Order['items'],
    subtotal: Number(row.subtotal),
    discount: Number(row.discount ?? 0),
    couponCode: (row.coupon_code as string | null) ?? null,
    secondaryCouponCode: (row.secondary_coupon_code as string | null) ?? null,
    shipping: Number(row.shipping),
    tax: Number(row.tax),
    total: Number(row.total),
    currency: row.currency as string,
    shippingAddress: row.shipping_address as Order['shippingAddress'],
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
    fulfillmentProvider: row.fulfillment_provider as Order['fulfillmentProvider'],
    fulfillmentOrderId: (row.fulfillment_order_id as string | null) ?? null,
    trackingNumber: (row.tracking_number as string | null) ?? null,
    trackingUrl: (row.tracking_url as string | null) ?? null,
    discordVerifiedAt: row.discord_verified_at ? (row.discord_verified_at as Date).toISOString() : null,
    source: (row.source as Order['source'] | null) ?? 'direct',
    campaign: (row.campaign as Order['campaign']) ?? null,
    duplicatePaymentIntentIds: (row.duplicate_payment_intent_ids as string[] | null) ?? [],
  }
}

export class PostgresOrderRepository implements OrderRepository {
  private pool: pg.Pool
  private ready: Promise<void>

  constructor(_connectionString: string) {
    this.pool = getPool()
    this.ready = this.pool
      .query(CREATE_TABLE_SQL)
      .then(() => this.pool.query(MIGRATE_SQL))
      .then(() => undefined)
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

  async findByStripeSessionId(sessionId: string): Promise<Order | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM orders WHERE stripe_session_id = $1', [sessionId])
    return rows[0] ? rowToOrder(rows[0]) : null
  }

  async findById(id: string): Promise<Order | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM orders WHERE id = $1', [id])
    return rows[0] ? rowToOrder(rows[0]) : null
  }

  async findByPaymentIntentId(paymentIntentId: string): Promise<Order | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM orders WHERE stripe_payment_intent_id = $1', [paymentIntentId])
    return rows[0] ? rowToOrder(rows[0]) : null
  }

  async findByOrderNumber(orderNumber: string): Promise<Order | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM orders WHERE order_number = $1', [orderNumber.toUpperCase()])
    return rows[0] ? rowToOrder(rows[0]) : null
  }

  async findByTrackingNumber(trackingNumber: string): Promise<Order | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM orders WHERE tracking_number = $1', [trackingNumber])
    return rows[0] ? rowToOrder(rows[0]) : null
  }

  async findByEmail(email: string): Promise<Order[]> {
    await this.ready
    const { rows } = await this.pool.query(
      'SELECT * FROM orders WHERE lower(customer_email) = lower($1) ORDER BY created_at DESC',
      [email]
    )
    return rows.map(rowToOrder)
  }

  async findAll(): Promise<Order[]> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM orders ORDER BY created_at DESC')
    return rows.map(rowToOrder)
  }

  async create(order: Order): Promise<Order> {
    await this.ready
    await this.pool.query(
      `INSERT INTO orders (
        id, order_number, stripe_session_id, payment_status, fulfillment_status, customer_email,
        items, subtotal, discount, coupon_code, secondary_coupon_code, shipping, tax, total, currency, shipping_address,
        created_at, updated_at, fulfillment_provider, fulfillment_order_id, tracking_number, tracking_url, discord_verified_at, locale,
        stripe_payment_intent_id, source, duplicate_payment_intent_ids, campaign
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)`,
      [
        order.id,
        order.orderNumber,
        order.stripeSessionId,
        order.paymentStatus,
        order.fulfillmentStatus,
        order.customer.email ?? null,
        JSON.stringify(order.items),
        order.subtotal,
        order.discount,
        order.couponCode,
        order.secondaryCouponCode,
        order.shipping,
        order.tax,
        order.total,
        order.currency,
        order.shippingAddress ? JSON.stringify(order.shippingAddress) : null,
        order.createdAt,
        order.updatedAt,
        order.fulfillmentProvider,
        order.fulfillmentOrderId,
        order.trackingNumber,
        order.trackingUrl,
        order.discordVerifiedAt,
        order.locale,
        order.stripePaymentIntentId,
        order.source,
        order.duplicatePaymentIntentIds,
        order.campaign ? JSON.stringify(order.campaign) : null,
      ]
    )
    return order
  }

  async update(id: string, patch: Partial<Order>): Promise<Order | null> {
    await this.ready
    const existing = await this.findById(id)
    if (!existing) return null
    const updated: Order = { ...existing, ...patch, updatedAt: new Date().toISOString() }
    await this.pool.query(
      `UPDATE orders SET
        stripe_session_id = $2, payment_status = $3, fulfillment_status = $4, customer_email = $5,
        shipping_address = $6, updated_at = $7, fulfillment_provider = $8,
        fulfillment_order_id = $9, tracking_number = $10, tracking_url = $11, discord_verified_at = $12,
        stripe_payment_intent_id = $13, coupon_code = $14, secondary_coupon_code = $15, discount = $16,
        total = $17, duplicate_payment_intent_ids = $18
      WHERE id = $1`,
      [
        id,
        updated.stripeSessionId,
        updated.paymentStatus,
        updated.fulfillmentStatus,
        updated.customer.email ?? null,
        updated.shippingAddress ? JSON.stringify(updated.shippingAddress) : null,
        updated.updatedAt,
        updated.fulfillmentProvider,
        updated.fulfillmentOrderId,
        updated.trackingNumber,
        updated.trackingUrl,
        updated.discordVerifiedAt,
        updated.stripePaymentIntentId,
        updated.couponCode,
        updated.secondaryCouponCode,
        updated.discount,
        updated.total,
        updated.duplicatePaymentIntentIds,
      ]
    )
    return updated
  }

  async discordAccountOnlyFrom(id: string): Promise<string | null> {
    await this.ready
    const { rows } = await this.pool.query(
      `SELECT discord_user_id FROM orders o WHERE id = $1 AND discord_user_id IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM orders other
         WHERE other.discord_user_id = o.discord_user_id AND other.id <> o.id AND other.payment_status = 'paid')`,
      [id]
    )
    return (rows[0]?.discord_user_id as string | undefined) ?? null
  }

  async claimForDiscord(id: string, discordUserId: string): Promise<boolean> {
    await this.ready
    // Orders verified before accounts were remembered have a date and no
    // account: they are used up.
    const { rowCount } = await this.pool.query(
      `UPDATE orders SET discord_user_id = $2
       WHERE id = $1 AND payment_status = 'paid'
         AND (discord_user_id = $2 OR (discord_user_id IS NULL AND discord_verified_at IS NULL))`,
      [id, discordUserId]
    )
    return (rowCount ?? 0) > 0
  }

  async remove(id: string): Promise<boolean> {
    await this.ready
    const { rowCount } = await this.pool.query('DELETE FROM orders WHERE id = $1', [id])
    return (rowCount ?? 0) > 0
  }
}
