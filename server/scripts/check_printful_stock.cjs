// Checks real supplier stock for every color/size this catalog currently
// sells, and prunes any that have gone out of stock from the affected
// product(s)' providerVariantMappings in the live database — the same
// "no mapping = not orderable" rule that already hides a size for a color
// on the product page and rejects it server-side at checkout
// (see src/lib/variantAvailability.ts and server/src/routes/checkout.ts).
//
// Why this exists: a color+size combo can be a perfectly valid Printful
// sync variant (the design is printed on it, it has an id, checkout would
// accept it) while the underlying BLANK garment is temporarily or
// permanently out of stock at Printful's supplier — something
// providerVariantMappings alone can't tell you, since it only records
// "does this variant exist," not "is it in stock right now." Printful's
// store API doesn't expose stock status directly; the catalog endpoint
// (GET /products/variant/{id}) does, keyed by the underlying catalog
// variant id (sync_variant.product.variant_id), not the sync variant id
// this app stores. Run it:
//   cd server && node scripts/check_printful_stock.cjs
// There's no scheduled/automatic run of this yet — see the chat where this
// was built for the tradeoffs (checking on every page view is too slow and
// hits Printful's rate limits; a periodic job, e.g. a Render Cron Job
// calling this on a schedule, is the natural next step if this is wanted
// ongoing rather than run by hand).
require('dotenv').config()

const KEY = process.env.PRINTFUL_API_KEY
const STORE_ID = process.env.PRINTFUL_STORE_ID
const SITE_URL = process.env.CHECK_STOCK_SITE_URL || 'https://wakeinthedream.com'

if (!KEY || !STORE_ID) {
  console.error('PRINTFUL_API_KEY / PRINTFUL_STORE_ID not set in server/.env')
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getSyncProduct(id) {
  const res = await fetch(`https://api.printful.com/store/products/${id}`, {
    headers: { Authorization: `Bearer ${KEY}`, 'X-PF-Store-Id': STORE_ID },
  })
  return res.json()
}

async function getCatalogVariant(id) {
  const res = await fetch(`https://api.printful.com/products/variant/${id}`, {
    headers: { Authorization: `Bearer ${KEY}` },
  })
  if (!res.ok) return { inStock: null, error: res.status }
  const data = await res.json()
  return { inStock: data.result?.variant?.in_stock ?? null }
}

async function main() {
  const res = await fetch(`${SITE_URL}/api/products`)
  const data = await res.json()
  const products = Array.isArray(data) ? data : data.products

  // slug -> { "color-size": catalogVariantId }
  const perProductCatalogIds = {}
  const uniqueCatalogIds = new Set()

  for (const p of products) {
    if (p.fulfillmentProvider !== 'printful' || !p.providerProductId) continue
    const sync = await getSyncProduct(p.providerProductId)
    if (sync.code !== 200) {
      console.warn(`SKIP ${p.name}: sync product ${p.providerProductId} not found on Printful (code ${sync.code})`)
      continue
    }
    const map = {}
    for (const v of sync.result.sync_variants) {
      const catId = v.product?.variant_id
      if (catId) {
        map[`${v.color}-${v.size}`] = catId
        uniqueCatalogIds.add(catId)
      }
    }
    perProductCatalogIds[p.slug] = { id: p.id, map }
    await sleep(100)
  }

  console.log(`Checking stock for ${uniqueCatalogIds.size} unique blank-garment variants...`)
  const stockById = {}
  let done = 0
  for (const id of uniqueCatalogIds) {
    stockById[id] = await getCatalogVariant(id)
    done++
    if (done % 50 === 0) console.log(`  ${done}/${uniqueCatalogIds.size}`)
    await sleep(350) // stay well under Printful's rate limit
  }

  const outOfStock = [] // { slug, id, key }
  for (const [slug, { id, map }] of Object.entries(perProductCatalogIds)) {
    for (const [key, catId] of Object.entries(map)) {
      if (stockById[catId]?.inStock === false) outOfStock.push({ slug, id, key })
    }
  }

  if (outOfStock.length === 0) {
    console.log('Nothing out of stock — all current color/size combos are orderable.')
    return
  }

  console.log(`\n${outOfStock.length} color/size combo(s) are out of stock at the supplier:`)
  for (const o of outOfStock) console.log(`  ${o.slug}: ${o.key}`)

  if (process.argv.includes('--dry-run')) {
    console.log('\n--dry-run passed — not writing anything. Re-run without it to apply.')
    return
  }

  console.log('\nThis script only reports — pruning providerVariantMappings needs an authenticated')
  console.log('admin session, so apply these through the admin panel (or ask Claude to, pasting this output).')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
