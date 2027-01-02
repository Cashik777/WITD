import { withReadableNames } from '../lib/productName.js'
import type pg from 'pg'
import { getPool } from '../lib/pgPool.js'
import type { Product } from '../models/Product.js'
import type { ProductRepository } from './productsDb.js'
import { seedProducts } from './productsDb.js'

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    idea TEXT,
    price NUMERIC NOT NULL,
    currency TEXT NOT NULL,
    category TEXT NOT NULL,
    collection TEXT NOT NULL,
    images JSONB NOT NULL,
    hover_image TEXT,
    images_by_color JSONB NOT NULL,
    colors JSONB NOT NULL,
    sizes JSONB NOT NULL,
    available_sizes JSONB NOT NULL,
    materials TEXT NOT NULL,
    fit TEXT NOT NULL,
    care_instructions TEXT NOT NULL,
    sku TEXT NOT NULL,
    tags JSONB NOT NULL,
    featured BOOLEAN NOT NULL DEFAULT false,
    is_new BOOLEAN NOT NULL DEFAULT false,
    bestseller BOOLEAN NOT NULL DEFAULT false,
    availability TEXT NOT NULL,
    fulfillment_provider TEXT NOT NULL,
    provider_product_id TEXT,
    provider_variant_mappings JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  );
`

// price_usd/price_eur were added after the table already existed in
// production — ADD COLUMN IF NOT EXISTS is safe to re-run and never touches
// existing rows.
const MIGRATE_SQL = `
  ALTER TABLE products ADD COLUMN IF NOT EXISTS price_usd NUMERIC;
  ALTER TABLE products ADD COLUMN IF NOT EXISTS price_eur NUMERIC;
  ALTER TABLE products ADD COLUMN IF NOT EXISTS translations JSONB;
  ALTER TABLE products ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public';
`

function rowToProduct(row: Record<string, unknown>): Product {
  return {
    id: row.id as string,
    slug: row.slug as string,
    name: row.name as string,
    description: row.description as string,
    idea: (row.idea as string | null) ?? undefined,
    translations: (row.translations as Product['translations'] | null) ?? undefined,
    price: Number(row.price),
    priceUSD: row.price_usd != null ? Number(row.price_usd) : null,
    priceEUR: row.price_eur != null ? Number(row.price_eur) : null,
    currency: row.currency as Product['currency'],
    category: row.category as Product['category'],
    collection: row.collection as string,
    images: row.images as string[],
    hoverImage: (row.hover_image as string | null) ?? undefined,
    imagesByColor: row.images_by_color as Record<string, string[]>,
    colors: row.colors as string[],
    sizes: row.sizes as string[],
    availableSizes: row.available_sizes as string[],
    materials: row.materials as string,
    fit: row.fit as string,
    careInstructions: row.care_instructions as string,
    sku: row.sku as string,
    tags: row.tags as string[],
    featured: row.featured as boolean,
    new: row.is_new as boolean,
    bestseller: row.bestseller as boolean,
    availability: row.availability as Product['availability'],
    visibility: (row.visibility as Product['visibility']) ?? 'public',
    fulfillmentProvider: row.fulfillment_provider as Product['fulfillmentProvider'],
    providerProductId: (row.provider_product_id as string | null) ?? null,
    providerVariantMappings: row.provider_variant_mappings as Product['providerVariantMappings'],
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
  }
}

const INSERT_COLUMNS = `
  id, slug, name, description, idea, price, price_usd, price_eur, currency, category, collection,
  images, hover_image, images_by_color, colors, sizes, available_sizes,
  materials, fit, care_instructions, sku, tags, featured, is_new, bestseller,
  availability, visibility, fulfillment_provider, provider_product_id, provider_variant_mappings,
  translations, created_at, updated_at
`

function toInsertValues(p: Product): unknown[] {
  return [
    p.id, p.slug, p.name, p.description, p.idea ?? null, p.price, p.priceUSD ?? null, p.priceEUR ?? null, p.currency, p.category, p.collection,
    JSON.stringify(p.images), p.hoverImage ?? null, JSON.stringify(p.imagesByColor), JSON.stringify(p.colors),
    JSON.stringify(p.sizes), JSON.stringify(p.availableSizes), p.materials, p.fit, p.careInstructions, p.sku,
    JSON.stringify(p.tags), p.featured, p.new, p.bestseller, p.availability, p.visibility, p.fulfillmentProvider,
    p.providerProductId, JSON.stringify(p.providerVariantMappings),
    p.translations ? JSON.stringify(p.translations) : null, p.createdAt, p.updatedAt,
  ]
}

export class PostgresProductRepository implements ProductRepository {
  private pool: pg.Pool
  private ready: Promise<void>

  constructor(_connectionString: string) {
    this.pool = getPool()
    this.ready = this.pool
      .query(CREATE_TABLE_SQL)
      .then(() => this.pool.query(MIGRATE_SQL))
      .then(async () => {
        const { rows } = await this.pool.query('SELECT COUNT(*) FROM products')
        if (Number(rows[0].count) === 0) {
          for (const product of seedProducts()) {
            await this.insert(product)
          }
        }
      })
      .then(() => undefined)
  }

  private async insert(p: Product): Promise<void> {
    const placeholders = Array.from({ length: 33 }, (_, i) => `$${i + 1}`).join(',')
    await this.pool.query(`INSERT INTO products (${INSERT_COLUMNS}) VALUES (${placeholders})`, toInsertValues(p))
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

  async findAll(): Promise<Product[]> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM products ORDER BY created_at ASC')
    return rows.map((row) => withReadableNames(rowToProduct(row)))
  }

  async findById(id: string): Promise<Product | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM products WHERE id = $1', [id])
    return rows[0] ? withReadableNames(rowToProduct(rows[0])) : null
  }

  async findBySlug(slug: string): Promise<Product | null> {
    await this.ready
    const { rows } = await this.pool.query('SELECT * FROM products WHERE slug = $1', [slug])
    return rows[0] ? withReadableNames(rowToProduct(rows[0])) : null
  }

  async create(product: Product): Promise<Product> {
    await this.ready
    await this.insert(product)
    return product
  }

  async update(id: string, patch: Partial<Product>): Promise<Product | null> {
    await this.ready
    const existing = await this.findById(id)
    if (!existing) return null
    const updated: Product = { ...existing, ...patch, updatedAt: new Date().toISOString() }
    await this.pool.query(
      `UPDATE products SET
        slug=$2, name=$3, description=$4, idea=$5, price=$6, price_usd=$7, price_eur=$8, currency=$9, category=$10, collection=$11,
        images=$12, hover_image=$13, images_by_color=$14, colors=$15, sizes=$16, available_sizes=$17,
        materials=$18, fit=$19, care_instructions=$20, sku=$21, tags=$22, featured=$23, is_new=$24,
        bestseller=$25, availability=$26, visibility=$27, fulfillment_provider=$28, provider_product_id=$29,
        provider_variant_mappings=$30, translations=$31, updated_at=$32
      WHERE id=$1`,
      [
        id, updated.slug, updated.name, updated.description, updated.idea ?? null, updated.price, updated.priceUSD ?? null, updated.priceEUR ?? null, updated.currency,
        updated.category, updated.collection, JSON.stringify(updated.images), updated.hoverImage ?? null,
        JSON.stringify(updated.imagesByColor), JSON.stringify(updated.colors), JSON.stringify(updated.sizes),
        JSON.stringify(updated.availableSizes), updated.materials, updated.fit, updated.careInstructions,
        updated.sku, JSON.stringify(updated.tags), updated.featured, updated.new, updated.bestseller,
        updated.availability, updated.visibility, updated.fulfillmentProvider, updated.providerProductId,
        JSON.stringify(updated.providerVariantMappings),
        updated.translations ? JSON.stringify(updated.translations) : null, updated.updatedAt,
      ]
    )
    return updated
  }

  async remove(id: string): Promise<boolean> {
    await this.ready
    const result = await this.pool.query('DELETE FROM products WHERE id = $1', [id])
    return (result.rowCount ?? 0) > 0
  }
}
