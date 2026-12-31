import type pg from 'pg'
import { getPool } from '../lib/pgPool.js'

// What buyers say about a piece. A review can only be written with a real
// order (routes/reviews.ts), and shows once the owner has read it. Nothing in
// the shop ever creates one by itself.
export type ReviewStatus = 'pending' | 'approved' | 'hidden'
export type ReviewFit = 'small' | 'true' | 'large'

export interface Review {
  id: string
  orderId: string
  productId: string
  author: string
  rating: number
  fit: ReviewFit | null
  body: string
  // Which one they bought, from the order.
  size: string
  color: string
  status: ReviewStatus
  createdAt: string
}

export interface ReviewRepository {
  // False when this order already has a review of this piece.
  add(review: Review): Promise<boolean>
  reviewed(orderId: string): Promise<string[]>
  approved(productId: string): Promise<Review[]>
  all(): Promise<Review[]>
  setStatus(id: string, status: ReviewStatus): Promise<boolean>
  remove(id: string): Promise<boolean>
}

const newestFirst = (a: Review, b: Review) => b.createdAt.localeCompare(a.createdAt)

export class InMemoryReviewRepository implements ReviewRepository {
  private reviews: Review[] = []

  async add(review: Review) {
    if (this.reviews.some((r) => r.orderId === review.orderId && r.productId === review.productId)) return false
    this.reviews.push(review)
    return true
  }

  async reviewed(orderId: string) {
    return this.reviews.filter((r) => r.orderId === orderId).map((r) => r.productId)
  }

  async approved(productId: string) {
    return this.reviews.filter((r) => r.productId === productId && r.status === 'approved').sort(newestFirst)
  }

  async all() {
    return [...this.reviews].sort(newestFirst)
  }

  async setStatus(id: string, status: ReviewStatus) {
    const review = this.reviews.find((r) => r.id === id)
    if (review) review.status = status
    return Boolean(review)
  }

  async remove(id: string) {
    const before = this.reviews.length
    this.reviews = this.reviews.filter((r) => r.id !== id)
    return this.reviews.length < before
  }
}

function rowToReview(row: Record<string, unknown>): Review {
  return {
    id: row.id as string,
    orderId: row.order_id as string,
    productId: row.product_id as string,
    author: row.author as string,
    rating: Number(row.rating),
    fit: (row.fit as ReviewFit | null) ?? null,
    body: row.body as string,
    size: row.size as string,
    color: row.color as string,
    status: row.status as ReviewStatus,
    createdAt: (row.created_at as Date).toISOString(),
  }
}

// A table of its own: nothing that exists is altered.
class PostgresReviewRepository implements ReviewRepository {
  private pool: pg.Pool = getPool()
  private ready: Promise<void> = this.pool
    .query(
      `CREATE TABLE IF NOT EXISTS reviews (
         id TEXT PRIMARY KEY,
         order_id TEXT NOT NULL,
         product_id TEXT NOT NULL,
         author TEXT NOT NULL,
         rating SMALLINT NOT NULL,
         fit TEXT,
         body TEXT NOT NULL,
         size TEXT NOT NULL,
         color TEXT NOT NULL,
         status TEXT NOT NULL,
         created_at TIMESTAMPTZ NOT NULL,
         UNIQUE (order_id, product_id)
       )`
    )
    .then(() => undefined)

  private async query(sql: string, values: unknown[] = []) {
    await this.ready
    return this.pool.query(sql, values)
  }

  async add(r: Review) {
    const { rowCount } = await this.query(
      `INSERT INTO reviews (id, order_id, product_id, author, rating, fit, body, size, color, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ON CONFLICT DO NOTHING`,
      [r.id, r.orderId, r.productId, r.author, r.rating, r.fit, r.body, r.size, r.color, r.status, r.createdAt]
    )
    return rowCount === 1
  }

  async reviewed(orderId: string) {
    const { rows } = await this.query('SELECT product_id FROM reviews WHERE order_id = $1', [orderId])
    return rows.map((r) => r.product_id as string)
  }

  async approved(productId: string) {
    const { rows } = await this.query(
      `SELECT * FROM reviews WHERE product_id = $1 AND status = 'approved' ORDER BY created_at DESC LIMIT 200`,
      [productId]
    )
    return rows.map(rowToReview)
  }

  async all() {
    const { rows } = await this.query('SELECT * FROM reviews ORDER BY created_at DESC LIMIT 1000')
    return rows.map(rowToReview)
  }

  async setStatus(id: string, status: ReviewStatus) {
    const { rowCount } = await this.query('UPDATE reviews SET status = $2 WHERE id = $1', [id, status])
    return rowCount === 1
  }

  async remove(id: string) {
    const { rowCount } = await this.query('DELETE FROM reviews WHERE id = $1', [id])
    return rowCount === 1
  }
}

export const reviewRepository: ReviewRepository = process.env.DATABASE_URL
  ? new PostgresReviewRepository()
  : new InMemoryReviewRepository()

export const averageRating = (reviews: Pick<Review, 'rating'>[]) =>
  Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
