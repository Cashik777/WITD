import { asyncRouter } from '../lib/asyncRouter.js'
import { tellWaiting } from '../lib/restock.js'
import multer from 'multer'
import { randomUUID } from 'crypto'
import { requireAdmin } from '../lib/requireAdmin.js'
import { productRepository } from '../data/productsDb.js'
import { orderRepository, isUsingDatabase } from '../data/db.js'
import { trafficRepository } from '../data/trafficDb.js'
import { categoryRepository } from '../data/categoriesDb.js'
import { isR2Configured, uploadProductImage, uploadProductVideo } from '../lib/r2.js'
import { isStripeConfigured } from '../lib/stripe.js'
import { isDiscordConfigured } from '../lib/discord.js'
import { isAuthConfigured } from '../lib/auth.js'
import {
  isEmailConfigured,
  isNewsletterConfigured,
  sendInProductionEmail,
  sendShippingNotificationEmail,
  sendDeliveredEmail,
  listNewsletterContacts,
} from '../lib/email.js'
import { isAfterShipConfigured } from '../lib/aftership.js'
import { getFulfillmentProvider } from '../lib/fulfillment/index.js'
import { customerRepository } from '../data/customersDb.js'
import { issueAndSendCode } from './account.js'
import { settingsRepository } from '../data/settingsDb.js'
import { normalizeMerchandising } from '../lib/merchandising.js'
import { loadMerchandising, MERCHANDISING_KEY } from './merchandising.js'
import type { Product } from '../models/Product.js'
import type { Order } from '../models/Order.js'

export const adminRouter = asyncRouter()
adminRouter.use(requireAdmin)

adminRouter.get('/health', async (_req, res) => {
  res.json({
    ok: true,
    stripeConfigured: isStripeConfigured,
    // Distinct from stripeConfigured (which only checks the secret key):
    // without this, /api/webhooks/stripe refuses every event (see its own
    // check), so payment still succeeds but fulfillment/confirmation email
    // never fires and the order sits "pending" forever. Worth its own flag.
    stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    printfulConfigured: Boolean(process.env.PRINTFUL_API_KEY && process.env.PRINTFUL_STORE_ID),
    printifyConfigured: Boolean(process.env.PRINTIFY_API_KEY && process.env.PRINTIFY_SHOP_ID),
    databaseConfigured: isUsingDatabase,
    databaseConnected: await orderRepository.ping(),
    productsDbConnected: await productRepository.ping(),
    discordConfigured: isDiscordConfigured,
    authConfigured: isAuthConfigured,
    uploadsConfigured: isR2Configured,
    emailConfigured: isEmailConfigured,
    newsletterConfigured: isNewsletterConfigured,
    aftershipConfigured: isAfterShipConfigured,
  })
})

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } })

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

// Builds a full Product from a partial admin-form payload, filling in
// reasonable defaults for anything omitted — the admin form doesn't force
// every field, but the storefront (and checkout validation) assumes all of
// them exist.
function productFromBody(body: Record<string, unknown>, existing?: Product): Omit<Product, 'createdAt' | 'updatedAt'> {
  const name = (body.name as string) ?? existing?.name ?? ''
  return {
    id: existing?.id ?? (body.id as string) ?? randomUUID(),
    slug: (body.slug as string) || existing?.slug || slugify(name),
    name,
    description: (body.description as string) ?? existing?.description ?? '',
    idea: (body.idea as string) ?? existing?.idea,
    translations: (body.translations as Product['translations']) ?? existing?.translations,
    price: Number(body.price ?? existing?.price ?? 0),
    priceUSD:
      body.priceUSD !== undefined && body.priceUSD !== null && body.priceUSD !== ''
        ? Number(body.priceUSD)
        : (existing?.priceUSD ?? null),
    priceEUR:
      body.priceEUR !== undefined && body.priceEUR !== null && body.priceEUR !== ''
        ? Number(body.priceEUR)
        : (existing?.priceEUR ?? null),
    currency: (body.currency as Product['currency']) ?? existing?.currency ?? 'CAD',
    category: (body.category as string) ?? existing?.category ?? '',
    collection: (body.collection as string) ?? existing?.collection ?? 'First Drop',
    images: (body.images as string[]) ?? existing?.images ?? [],
    hoverImage: (body.hoverImage as string) ?? existing?.hoverImage,
    imagesByColor: (body.imagesByColor as Record<string, string[]>) ?? existing?.imagesByColor ?? {},
    colors: (body.colors as string[]) ?? existing?.colors ?? [],
    sizes: (body.sizes as string[]) ?? existing?.sizes ?? ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    availableSizes: (body.availableSizes as string[]) ?? existing?.availableSizes ?? [],
    materials: (body.materials as string) ?? existing?.materials ?? '',
    fit: (body.fit as string) ?? existing?.fit ?? '',
    careInstructions: (body.careInstructions as string) ?? existing?.careInstructions ?? '',
    sku: (body.sku as string) ?? existing?.sku ?? '',
    tags: (body.tags as string[]) ?? existing?.tags ?? [],
    featured: Boolean(body.featured ?? existing?.featured ?? false),
    new: Boolean(body.new ?? existing?.new ?? false),
    bestseller: Boolean(body.bestseller ?? existing?.bestseller ?? false),
    availability: (body.availability as Product['availability']) ?? existing?.availability ?? 'in_stock',
    visibility: (body.visibility as Product['visibility']) ?? existing?.visibility ?? 'public',
    fulfillmentProvider: (body.fulfillmentProvider as Product['fulfillmentProvider']) ?? existing?.fulfillmentProvider ?? 'mock',
    providerProductId: (body.providerProductId as string) ?? existing?.providerProductId ?? null,
    providerVariantMappings: (body.providerVariantMappings as Product['providerVariantMappings']) ?? existing?.providerVariantMappings ?? {},
  }
}

adminRouter.get('/products', async (_req, res) => {
  const products = await productRepository.findAll()
  res.json({ products })
})

adminRouter.post('/products', async (req, res) => {
  try {
    const draft = productFromBody(req.body)
    if (!draft.name || !draft.price) {
      return res.status(400).json({ error: 'Name and price are required.' })
    }
    const now = new Date().toISOString()
    const product = await productRepository.create({ ...draft, createdAt: now, updatedAt: now })
    res.status(201).json({ product })
  } catch (err) {
    console.error('Create product failed', err)
    res.status(500).json({ error: 'Could not create product — check the slug is unique.' })
  }
})

adminRouter.put('/products/:id', async (req, res) => {
  const existing = await productRepository.findById(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Product not found.' })
  try {
    const patch = productFromBody(req.body, existing)
    const updated = await productRepository.update(req.params.id, patch)
    res.json({ product: updated })
    if (updated) tellWaiting(updated).catch((err) => console.error('Restock emails failed', err))
  } catch (err) {
    console.error('Update product failed', err)
    res.status(500).json({ error: 'Could not update product.' })
  }
})

adminRouter.delete('/products/:id', async (req, res) => {
  const removed = await productRepository.remove(req.params.id)
  if (!removed) return res.status(404).json({ error: 'Product not found.' })
  res.json({ ok: true })
})

// Cloudinary (the only image host this ever uploaded to) is no longer used —
// its free-tier credits got burned by the AI background-removal add-on and
// the account was deactivated. Product photos are now committed to the repo
// as static files (see scripts/migrate_product_images.cjs) and served
// straight from this server, which has no persistent disk to save a live
// upload to anyway — Render wipes anything not in the git-built image on
// every deploy. A new product's photos go through that script, not this
// endpoint.
// Cloudinary (the original image host) was dropped after its free-tier
// account got deactivated — the bulk catalog now lives as static files
// committed to the repo (scripts/migrate_product_images.cjs), but a live
// admin upload still needs *somewhere* persistent to land, since Render's
// own filesystem is wiped on every deploy. R2 fills that gap: same
// trim+flatten+resize pipeline as the migration script, uploaded straight
// to a public bucket, returning a base path that fits into images /
// hoverImage / imagesByColor exactly like any other product photo.
adminRouter.post('/upload', upload.single('file'), async (req, res) => {
  if (!isR2Configured) {
    return res.status(503).json({ error: 'Image uploads are not configured yet.' })
  }
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' })
  }
  try {
    const url = await uploadProductImage(req.file.buffer)
    res.json({ url })
  } catch (err) {
    console.error('Image upload failed', err)
    res.status(500).json({ error: 'Upload failed. Please try again.' })
  }
})

const videoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }).single('file')

adminRouter.post('/upload-video', (req, res) => {
  if (!isR2Configured) return res.status(503).json({ error: 'Uploads are not configured yet.' })
  videoUpload(req, res, async (tooBig) => {
    if (tooBig) return res.status(400).json({ error: 'The video is larger than 20 MB.' })
    if (!req.file || req.file.size < 100) return res.status(400).json({ error: 'No file uploaded.' })
    try {
      const url = await uploadProductVideo(req.file.buffer)
      if (!url) return res.status(400).json({ error: 'Only MP4 and WebM videos work here.' })
      res.json({ url })
    } catch (err) {
      console.error('Video upload failed', err)
      res.status(500).json({ error: 'Upload failed. Please try again.' })
    }
  })
})

adminRouter.get('/orders', async (_req, res) => {
  const orders = await orderRepository.findAll()
  res.json({ orders })
})

adminRouter.get('/customers', async (_req, res) => {
  const [customers, orders] = await Promise.all([customerRepository.findAll(), orderRepository.findAll()])
  const emailsWithOrders = new Set(orders.map((o) => o.customer.email?.toLowerCase()).filter(Boolean))
  res.json({
    customers: customers.map((c) => ({
      id: c.id,
      email: c.email,
      createdAt: c.createdAt,
      emailVerified: c.emailVerified,
      lastLoginAt: c.lastLoginAt,
      verificationEmailStatus: c.verificationEmailStatus,
      verificationEmailStatusAt: c.verificationEmailStatusAt,
      hasOrdered: emailsWithOrders.has(c.email.toLowerCase()),
    })),
  })
})

// Manual resend for an account whose verification email bounced, was marked
// spam, or failed outright — same send path as a real registration/login
// resend, just triggered by us instead of the customer asking again.
adminRouter.post('/customers/:id/resend-verification', async (req, res) => {
  const customer = await customerRepository.findById(req.params.id)
  if (!customer) return res.status(404).json({ error: 'Customer not found.' })
  if (customer.emailVerified) return res.status(400).json({ error: 'This account is already verified.' })

  try {
    await issueAndSendCode(customer.id, customer.email, 'en')
  } catch (err) {
    console.error('Admin-triggered verification resend failed:', err)
    return res.status(502).json({ error: 'Could not send the verification email.' })
  }
  res.json({ ok: true })
})

adminRouter.get('/newsletter', async (_req, res) => {
  if (!isNewsletterConfigured) {
    return res.status(503).json({ error: 'Newsletter signup is not configured.' })
  }
  try {
    const contacts = await listNewsletterContacts()
    res.json({ contacts })
  } catch (err) {
    console.error('Failed to list newsletter contacts:', err)
    res.status(502).json({ error: 'Could not reach Resend to list subscribers.' })
  }
})

const TRAFFIC_PERIOD_DAYS: Record<string, number | null> = {
  today: 0,
  '7d': 7,
  '30d': 30,
  all: null,
}

adminRouter.get('/traffic', async (req, res) => {
  const period = typeof req.query.period === 'string' && req.query.period in TRAFFIC_PERIOD_DAYS ? req.query.period : '7d'
  const days = TRAFFIC_PERIOD_DAYS[period]
  const since =
    days === null
      ? null
      : new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  // Default true — "clean" stats are the common case; the admin Traffic
  // page's checkbox passes excludeInternal=false to see everything,
  // including browsers marked via /?internal=1 (see src/App.tsx).
  const excludeInternal = req.query.excludeInternal !== 'false'

  const [bySource, byProduct, events] = await Promise.all([
    trafficRepository.getSourceSummary(since, excludeInternal),
    trafficRepository.getProductSummary(since, excludeInternal),
    trafficRepository.getEventSummary(since, excludeInternal),
  ])
  res.json({ period, bySource, byProduct, events })
})

// Units really sold per product, counted from paid orders. Shown next to the
// bestseller picker so that label is only ever given to something that sold.
async function unitsSold(): Promise<Record<string, number>> {
  const sold: Record<string, number> = {}
  for (const order of await orderRepository.findAll()) {
    if (order.paymentStatus !== 'paid') continue
    for (const item of order.items) sold[item.productId] = (sold[item.productId] ?? 0) + item.quantity
  }
  return sold
}

adminRouter.get('/merchandising', async (_req, res) => {
  const [merchandising, sold] = await Promise.all([loadMerchandising(), unitsSold()])
  res.json({ merchandising, unitsSold: sold })
})

adminRouter.put('/merchandising', async (req, res) => {
  const merchandising = normalizeMerchandising(req.body)
  await settingsRepository.set(MERCHANDISING_KEY, merchandising)
  res.json({ merchandising })
})

// Manual fallback for fulfillment/tracking info — the Printful webhook (see
// routes/webhooks.ts) fills this in automatically for Printful orders, but
// this covers Printify orders (no webhook wired up yet), a missed/failed
// webhook delivery, or correcting a mistake.
const EDITABLE_FULFILLMENT_STATUSES = ['pending', 'submitted', 'in_production', 'shipped', 'delivered', 'cancelled', 'failed']
// paymentStatus is editable too, e.g. to correct a disputed/manually-settled
// order. Deliberately NOT wired to fulfillment submission or the order
// confirmation email the way the real Stripe webhook is — those should only
// ever fire from an actual payment event, never a manual status edit.
const EDITABLE_PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded']
adminRouter.patch('/orders/:id', async (req, res) => {
  const order = await orderRepository.findById(req.params.id)
  if (!order) return res.status(404).json({ error: 'Order not found.' })

  const patch: {
    fulfillmentStatus?: Order['fulfillmentStatus']
    paymentStatus?: Order['paymentStatus']
    trackingNumber?: string | null
    trackingUrl?: string | null
  } = {}
  if (req.body?.fulfillmentStatus !== undefined) {
    if (!EDITABLE_FULFILLMENT_STATUSES.includes(req.body.fulfillmentStatus)) {
      return res.status(400).json({ error: 'Invalid fulfillment status.' })
    }
    patch.fulfillmentStatus = req.body.fulfillmentStatus
  }
  if (req.body?.paymentStatus !== undefined) {
    if (!EDITABLE_PAYMENT_STATUSES.includes(req.body.paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' })
    }
    patch.paymentStatus = req.body.paymentStatus
  }
  if (req.body?.trackingNumber !== undefined) {
    patch.trackingNumber = String(req.body.trackingNumber).trim() || null
  }
  if (req.body?.trackingUrl !== undefined) {
    patch.trackingUrl = String(req.body.trackingUrl).trim() || null
  }

  const updated = await orderRepository.update(order.id, patch)

  // Tell the fulfillment provider too — otherwise cancelling here only ever
  // changed our own record, and Printful/Printify would go on producing and
  // shipping an order the customer (or we) just cancelled.
  if (
    updated &&
    patch.fulfillmentStatus === 'cancelled' &&
    order.fulfillmentStatus !== 'cancelled' &&
    order.fulfillmentProvider &&
    order.fulfillmentProvider !== 'mock' &&
    order.fulfillmentOrderId
  ) {
    try {
      await getFulfillmentProvider(order.fulfillmentProvider).cancelOrder(order.fulfillmentOrderId)
    } catch (cancelErr) {
      // Printful/Printify legitimately reject cancelling an order that's
      // already shipped/fulfilled — log and keep our own status change
      // either way, since a human just made this call deliberately.
      console.error(`Provider cancelOrder failed for order ${order.id}`, cancelErr)
    }
  }

  // Same transition-triggered notifications as the Printful webhook (see
  // routes/webhooks.ts) — covers Printify orders, "delivered" (which has no
  // automated signal at all — see sendDeliveredEmail), and any case where a
  // human is setting a status by hand instead of a webhook doing it.
  const FULFILLMENT_EMAIL_BY_STATUS: Partial<Record<Order['fulfillmentStatus'], (o: Order) => Promise<void>>> = {
    in_production: sendInProductionEmail,
    shipped: sendShippingNotificationEmail,
    delivered: sendDeliveredEmail,
  }
  const sendForTransition = patch.fulfillmentStatus && FULFILLMENT_EMAIL_BY_STATUS[patch.fulfillmentStatus]
  if (updated && sendForTransition && patch.fulfillmentStatus !== order.fulfillmentStatus) {
    try {
      await sendForTransition(updated)
    } catch (emailErr) {
      console.error(`Fulfillment notification email failed for order ${order.id}`, emailErr)
    }
  }

  res.json({ order: updated })
})

// Deliberately only for abandoned/test checkouts, not a general "cancel an
// order" tool — paymentStatus !== 'pending' means Stripe actually processed
// something for it (paid, refunded, etc.), and deleting that row would
// destroy real accounting history rather than just clearing clutter.
adminRouter.delete('/orders/:id', async (req, res) => {
  const order = await orderRepository.findById(req.params.id)
  if (!order) return res.status(404).json({ error: 'Order not found.' })
  if (order.paymentStatus !== 'pending') {
    return res.status(409).json({ error: 'Only pending (abandoned/test) orders can be deleted.' })
  }
  const removed = await orderRepository.remove(req.params.id)
  res.json({ removed })
})

adminRouter.get('/categories', async (_req, res) => {
  const categories = await categoryRepository.findAll()
  res.json({ categories })
})

adminRouter.post('/categories', async (req, res) => {
  const name = String(req.body?.name ?? '').trim()
  if (!name) return res.status(400).json({ error: 'Name is required.' })
  const parentId = req.body?.parentId ? String(req.body.parentId) : null
  try {
    const category = await categoryRepository.create({ name, slug: slugify(name), parentId })
    res.status(201).json({ category })
  } catch (err) {
    console.error('Create category failed', err)
    res.status(500).json({ error: 'Could not create category — check the name is unique.' })
  }
})

adminRouter.put('/categories/:id', async (req, res) => {
  const name = req.body?.name !== undefined ? String(req.body.name).trim() : undefined
  const parentId = req.body?.parentId !== undefined ? (req.body.parentId ? String(req.body.parentId) : null) : undefined
  if (parentId === req.params.id) {
    return res.status(400).json({ error: 'A category cannot be its own parent.' })
  }
  try {
    const updated = await categoryRepository.update(req.params.id, {
      ...(name !== undefined ? { name, slug: slugify(name) } : {}),
      ...(parentId !== undefined ? { parentId } : {}),
    })
    if (!updated) return res.status(404).json({ error: 'Category not found.' })
    res.json({ category: updated })
  } catch (err) {
    console.error('Update category failed', err)
    res.status(500).json({ error: 'Could not update category.' })
  }
})

adminRouter.delete('/categories/:id', async (req, res) => {
  const target = await categoryRepository.findById(req.params.id)
  if (!target) return res.status(404).json({ error: 'Category not found.' })

  // Product.category stores the category *name* (matching the original
  // seed data), not its id — simple and human-readable, at the cost of a
  // product becoming orphaned if a category is later renamed rather than
  // recreated. Fine at this catalog's scale.
  const products = await productRepository.findAll()
  if (products.some((p) => p.category === target.name)) {
    return res.status(409).json({ error: 'Move or reassign products out of this category before deleting it.' })
  }
  const categories = await categoryRepository.findAll()
  if (categories.some((c) => c.parentId === req.params.id)) {
    return res.status(409).json({ error: 'Delete or reassign subcategories before deleting this category.' })
  }
  await categoryRepository.remove(req.params.id)
  res.json({ ok: true })
})
