import type pg from 'pg'
import { getPool } from '../lib/pgPool.js'

// Who asked to be told when a sold-out piece is back. An address is kept for
// that one email and deleted once it has been sent (lib/restock.ts).
export interface RestockRequest {
  productId: string
  email: string
  locale: string
}

export interface RestockRepository {
  // Asking twice changes nothing.
  add(request: RestockRequest): Promise<void>
  waiting(productId: string): Promise<RestockRequest[]>
  remove(productId: string, email: string): Promise<void>
}

export class InMemoryRestockRepository implements RestockRepository {
  private requests: RestockRequest[] = []

  async add(request: RestockRequest) {
    await this.remove(request.productId, request.email)
    this.requests.push(request)
  }

  async waiting(productId: string) {
    return this.requests.filter((r) => r.productId === productId)
  }

  async remove(productId: string, email: string) {
    this.requests = this.requests.filter((r) => r.productId !== productId || r.email !== email)
  }
}

// A table of its own: nothing that exists is altered. Made on first use, so a
// database that is slow to wake up can't stop the shop from starting.
class PostgresRestockRepository implements RestockRepository {
  private pool: pg.Pool = getPool()
  private ready = false

  private async query(sql: string, values: unknown[]) {
    if (!this.ready) {
      await this.pool.query(
        `CREATE TABLE IF NOT EXISTS restock_requests (
           product_id TEXT NOT NULL,
           email TEXT NOT NULL,
           locale TEXT NOT NULL,
           created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
           PRIMARY KEY (product_id, email)
         )`
      )
      this.ready = true
    }
    return this.pool.query(sql, values)
  }

  async add(r: RestockRequest) {
    await this.query(
      `INSERT INTO restock_requests (product_id, email, locale) VALUES ($1, $2, $3)
       ON CONFLICT (product_id, email) DO UPDATE SET locale = excluded.locale`,
      [r.productId, r.email, r.locale]
    )
  }

  async waiting(productId: string) {
    const { rows } = await this.query('SELECT * FROM restock_requests WHERE product_id = $1 ORDER BY created_at LIMIT 2000', [productId])
    return rows.map((r) => ({ productId: r.product_id as string, email: r.email as string, locale: r.locale as string }))
  }

  async remove(productId: string, email: string) {
    await this.query('DELETE FROM restock_requests WHERE product_id = $1 AND email = $2', [productId, email])
  }
}

export const restockRepository: RestockRepository = process.env.DATABASE_URL
  ? new PostgresRestockRepository()
  : new InMemoryRestockRepository()
