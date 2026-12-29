import type pg from 'pg'
import { randomUUID } from 'crypto'
import { getPool } from '../lib/pgPool.js'
import type { Customer, CustomerProfile, EmailVerification, VerificationEmailStatus } from '../models/Customer.js'
import type { CustomerRepository } from './customersDb.js'
import { normalizeWishlist, type WishlistItem } from '../lib/wishlist.js'

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
  );
`

// Added after the table already existed in production, so these ride in as
// ALTERs rather than being part of CREATE_TABLE_SQL.
const ADD_VERIFICATION_COLUMNS_SQL = `
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS verification_code_hash TEXT;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS verification_expires_at TIMESTAMPTZ;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS verification_attempts INT NOT NULL DEFAULT 0;
`

// Optional profile fields, filled in from the account page after signup —
// see the comment on Customer in models/Customer.ts.
const ADD_PROFILE_COLUMNS_SQL = `
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS first_name TEXT;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS last_name TEXT;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS age INT;
`

// Powers the admin Customers tab — see models/Customer.ts for what each
// field means.
const ADD_ADMIN_VISIBILITY_COLUMNS_SQL = `
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS verification_email_id TEXT;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS verification_email_status TEXT;
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS verification_email_status_at TIMESTAMPTZ;
`

// Saved pieces, synced from the wishlist page. NULL for every existing account.
const ADD_WISHLIST_COLUMN_SQL = `
  ALTER TABLE customers ADD COLUMN IF NOT EXISTS wishlist JSONB;
`

function rowToCustomer(row: Record<string, unknown>): Customer {
  return {
    id: row.id as string,
    email: row.email as string,
    passwordHash: row.password_hash as string,
    emailVerified: row.email_verified as boolean,
    firstName: (row.first_name as string | null) ?? null,
    lastName: (row.last_name as string | null) ?? null,
    age: (row.age as number | null) ?? null,
    createdAt: (row.created_at as Date).toISOString(),
    lastLoginAt: row.last_login_at ? (row.last_login_at as Date).toISOString() : null,
    verificationEmailId: (row.verification_email_id as string | null) ?? null,
    verificationEmailStatus: (row.verification_email_status as VerificationEmailStatus | null) ?? null,
    verificationEmailStatusAt: row.verification_email_status_at ? (row.verification_email_status_at as Date).toISOString() : null,
  }
}

export class PostgresCustomerRepository implements CustomerRepository {
  private pool: pg.Pool
  private ready: Promise<void>

  constructor(_connectionString: string) {
    this.pool = getPool()
    this.ready = this.pool
      .query(CREATE_TABLE_SQL)
      .then(() => this.pool.query(ADD_VERIFICATION_COLUMNS_SQL))
      .then(() => this.pool.query(ADD_PROFILE_COLUMNS_SQL))
      .then(() => this.pool.query(ADD_ADMIN_VISIBILITY_COLUMNS_SQL))
      .then(() => this.pool.query(ADD_WISHLIST_COLUMN_SQL))
      .then(() => undefined)
  }

  async getWishlist(customerId: string): Promise<WishlistItem[]> {
    await this.ready
    const { rows } = await this.pool.query('SELECT wishlist FROM customers WHERE id = $1', [customerId])
    return normalizeWishlist(rows[0]?.wishlist)
  }

  async setWishlist(customerId: string, items: WishlistItem[]): Promise<void> {
    await this.ready
    await this.pool.query('UPDATE customers SET wishlist = $1 WHERE id = $2', [JSON.stringify(items), customerId])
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

  async findByEmail(email: string): Promise<Customer | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM customers WHERE email = $1', [email.toLowerCase()])
    return rows[0] ? rowToCustomer(rows[0]) : null
  }

  async findById(id: string): Promise<Customer | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM customers WHERE id = $1', [id])
    return rows[0] ? rowToCustomer(rows[0]) : null
  }

  async findAll(): Promise<Customer[]> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM customers ORDER BY created_at DESC')
    return rows.map(rowToCustomer)
  }

  async create(
    customer: Omit<
      Customer,
      | 'id'
      | 'createdAt'
      | 'emailVerified'
      | 'firstName'
      | 'lastName'
      | 'age'
      | 'lastLoginAt'
      | 'verificationEmailId'
      | 'verificationEmailStatus'
      | 'verificationEmailStatusAt'
    >
  ): Promise<Customer> {
    await this.ready
    const full: Customer = {
      ...customer,
      id: randomUUID(),
      emailVerified: false,
      firstName: null,
      lastName: null,
      age: null,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
      verificationEmailId: null,
      verificationEmailStatus: null,
      verificationEmailStatusAt: null,
    }
    await this.pool.query(
      'INSERT INTO customers (id, email, password_hash, email_verified, created_at) VALUES ($1,$2,$3,$4,$5)',
      [full.id, full.email.toLowerCase(), full.passwordHash, full.emailVerified, full.createdAt]
    )
    return full
  }

  async updateProfile(customerId: string, profile: CustomerProfile): Promise<Customer> {
    await this.ready
    const { rows } = await this.pool.query(
      'UPDATE customers SET first_name = $1, last_name = $2, age = $3 WHERE id = $4 RETURNING *',
      [profile.firstName, profile.lastName, profile.age, customerId]
    )
    return rowToCustomer(rows[0])
  }

  async setVerification(customerId: string, verification: EmailVerification): Promise<void> {
    await this.ready
    await this.pool.query(
      'UPDATE customers SET verification_code_hash = $1, verification_expires_at = $2, verification_attempts = $3 WHERE id = $4',
      [verification.codeHash, verification.expiresAt, verification.attempts, customerId]
    )
  }

  async getVerification(customerId: string): Promise<EmailVerification | null> {
    await this.ready
    const { rows } = await this.pool.query(
      'SELECT verification_code_hash, verification_expires_at, verification_attempts FROM customers WHERE id = $1',
      [customerId]
    )
    const row = rows[0]
    if (!row || !row.verification_code_hash || !row.verification_expires_at) return null
    return {
      codeHash: row.verification_code_hash as string,
      expiresAt: (row.verification_expires_at as Date).toISOString(),
      attempts: row.verification_attempts as number,
    }
  }

  async incrementVerificationAttempts(customerId: string): Promise<void> {
    await this.ready
    await this.pool.query('UPDATE customers SET verification_attempts = verification_attempts + 1 WHERE id = $1', [
      customerId,
    ])
  }

  async markVerified(customerId: string): Promise<void> {
    await this.ready
    await this.pool.query(
      `UPDATE customers
       SET email_verified = TRUE, verification_code_hash = NULL, verification_expires_at = NULL, verification_attempts = 0
       WHERE id = $1`,
      [customerId]
    )
  }

  async touchLastLogin(customerId: string): Promise<void> {
    await this.ready
    await this.pool.query('UPDATE customers SET last_login_at = $1 WHERE id = $2', [new Date().toISOString(), customerId])
  }

  async setVerificationEmailSent(customerId: string, emailId: string): Promise<void> {
    await this.ready
    await this.pool.query(
      `UPDATE customers
       SET verification_email_id = $1, verification_email_status = 'sent', verification_email_status_at = $2
       WHERE id = $3`,
      [emailId, new Date().toISOString(), customerId]
    )
  }

  async setVerificationEmailFailed(customerId: string): Promise<void> {
    await this.ready
    await this.pool.query(
      `UPDATE customers
       SET verification_email_id = NULL, verification_email_status = 'failed', verification_email_status_at = $1
       WHERE id = $2`,
      [new Date().toISOString(), customerId]
    )
  }

  async setVerificationEmailStatusByEmailId(emailId: string, status: VerificationEmailStatus): Promise<void> {
    await this.ready
    await this.pool.query(
      `UPDATE customers SET verification_email_status = $1, verification_email_status_at = $2 WHERE verification_email_id = $3`,
      [status, new Date().toISOString(), emailId]
    )
  }
}
