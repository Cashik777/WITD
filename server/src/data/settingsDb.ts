import type pg from 'pg'
import { getPool } from '../lib/pgPool.js'

// Small key/value store for admin-edited site settings (see
// lib/merchandising.ts). A new table of its own: nothing existing is altered,
// and an empty table simply means "use the defaults".
export interface SettingsRepository {
  get(key: string): Promise<unknown | null>
  set(key: string, value: unknown): Promise<void>
}

class InMemorySettingsRepository implements SettingsRepository {
  private values = new Map<string, unknown>()

  async get(key: string): Promise<unknown | null> {
    return this.values.get(key) ?? null
  }

  async set(key: string, value: unknown): Promise<void> {
    this.values.set(key, value)
  }
}

class PostgresSettingsRepository implements SettingsRepository {
  private pool: pg.Pool = getPool()
  private ready: Promise<void> = this.pool
    .query(
      `CREATE TABLE IF NOT EXISTS site_settings (
         key TEXT PRIMARY KEY,
         value JSONB NOT NULL,
         updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       )`
    )
    .then(() => undefined)

  async get(key: string): Promise<unknown | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT value FROM site_settings WHERE key = $1', [key])
    return rows[0]?.value ?? null
  }

  async set(key: string, value: unknown): Promise<void> {
    await this.ready
    await this.pool.query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, JSON.stringify(value)]
    )
  }
}

export const settingsRepository: SettingsRepository = process.env.DATABASE_URL
  ? new PostgresSettingsRepository()
  : new InMemorySettingsRepository()
