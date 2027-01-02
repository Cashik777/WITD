import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { describe, expect, it, beforeAll } from 'vitest'
import type { Product } from '../models/Product.js'

// A trimmed-down stand-in for the real index.html — only the tags
// renderProductMeta/renderGenericPageMeta actually touch, so a test here
// fails on a real behavior change rather than on unrelated template drift.
const TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>WITD — Wake In The Dream</title>
    <meta name="description" content="Generic site description." />
    <meta property="og:title" content="WITD — Wake In The Dream" />
    <meta property="og:description" content="Generic og description." />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://wakeinthedream.com/" />
    <meta property="og:image" content="https://wakeinthedream.com/assets/og/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:title" content="WITD — Wake In The Dream" />
    <meta name="twitter:description" content="Generic twitter description." />
    <meta name="twitter:image" content="https://wakeinthedream.com/assets/og/og-image.png" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`

function fakeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    slug: 'test-tee',
    name: 'Test Tee',
    description: 'A perfectly normal description.',
    price: 45,
    priceUSD: null,
    priceEUR: null,
    currency: 'CAD',
    category: 'T-Shirts',
    collection: 'First Drop',
    images: ['/products/test-tee/black-front'],
    imagesByColor: { Black: ['/products/test-tee/black-front', '/products/test-tee/black-back'] },
    colors: ['Black'],
    sizes: ['S', 'M', 'L'],
    availableSizes: ['S', 'M', 'L'],
    materials: '100% cotton',
    fit: 'Unisex, true to size',
    careInstructions: 'Machine wash cold',
    sku: 'WITD-TEST-001',
    tags: [],
    featured: false,
    new: false,
    bestseller: false,
    availability: 'in_stock',
    visibility: 'public',
    fulfillmentProvider: 'printful',
    providerProductId: null,
    providerVariantMappings: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

let distPath: string
let ssrHtml: typeof import('./ssrHtml.js')

beforeAll(async () => {
  distPath = mkdtempSync(path.join(tmpdir(), 'witd-ssr-test-'))
  writeFileSync(path.join(distPath, 'index.html'), TEMPLATE, 'utf8')
  ssrHtml = await import('./ssrHtml.js')
})

describe('renderProductMeta', () => {
  it('injects the product name/description into title, meta, og, and twitter tags', () => {
    const html = ssrHtml.renderProductMeta(
      distPath,
      fakeProduct(),
      'en',
      'https://wakeinthedream.com/product/test-tee',
    )
    expect(html).toContain('<title>Test Tee — WITD</title>')
    expect(html).toContain('name="description" content="A perfectly normal description."')
    expect(html).toContain('property="og:title" content="Test Tee — WITD"')
    expect(html).toContain('property="og:type" content="product"')
    expect(html).toContain('property="og:url" content="https://wakeinthedream.com/product/test-tee"')
    expect(html).toContain('property="og:image" content="https://wakeinthedream.com/products/test-tee/black-front-1400x1750.jpg"')
    expect(html).toContain('name="twitter:title" content="Test Tee — WITD"')
    expect(html).toContain('<link rel="canonical" href="https://wakeinthedream.com/product/test-tee" />')
  })

  it('embeds a Product JSON-LD block with the real price and SKU', () => {
    const html = ssrHtml.renderProductMeta(
      distPath,
      fakeProduct({ price: 48.5, sku: 'WITD-X-002', availability: 'sold_out' }),
      'en',
      'https://wakeinthedream.com/product/test-tee',
    )
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    expect(match).toBeTruthy()
    const jsonLd = JSON.parse(match![1])
    expect(jsonLd['@type']).toBe('Product')
    expect(jsonLd.sku).toBe('WITD-X-002')
    expect(jsonLd.offers.price).toBe('48.50')
    expect(jsonLd.offers.priceCurrency).toBe('CAD')
    expect(jsonLd.offers.availability).toBe('https://schema.org/OutOfStock')
  })

  it('tells search engines what delivery costs and how long a return can wait, for every color', () => {
    const blocks = (price: number) => {
      const html = ssrHtml.renderProductMeta(distPath, fakeProduct({ price, colors: ['Black', 'White'] }), 'en', 'https://wakeinthedream.com/product/test-tee')
      return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
    }
    const [group, shipping, returns] = blocks(65)
    expect(group.hasVariant).toHaveLength(2)
    for (const variant of group.hasVariant) {
      expect(variant.description).toBe('A perfectly normal description.')
      expect(variant.offers.shippingDetails['@id']).toBe(shipping['@id'])
      expect(variant.offers.hasMerchantReturnPolicy['@id']).toBe(returns['@id'])
    }
    expect(shipping.shippingRate).toMatchObject({ value: 30, currency: 'CAD' })
    expect(shipping.shippingDestination).toHaveLength(returns.applicableCountry.length)
    expect(returns.merchantReturnDays).toBe(14)
    // Decided case by case, so neither "free" nor "the customer pays" may be claimed.
    expect(returns).not.toHaveProperty('returnFees')
    expect(blocks(182)[1].shippingRate.value).toBe(0)
  })

  it('uses the locale-specific translation when present, falling back to English fields otherwise', () => {
    const product = fakeProduct({
      translations: { fr: { name: 'Le Tee', description: 'Une description en français.' } },
    })
    const fr = ssrHtml.renderProductMeta(distPath, product, 'fr', 'https://wakeinthedream.com/fr/product/test-tee')
    expect(fr).toContain('<title>Le Tee — WITD</title>')
    expect(fr).toContain('name="description" content="Une description en français."')

    const de = ssrHtml.renderProductMeta(distPath, product, 'de', 'https://wakeinthedream.com/de/product/test-tee')
    expect(de).toContain('<title>Test Tee — WITD</title>')
  })

  it('HTML-escapes a product name/description that contains markup or quotes', () => {
    const product = fakeProduct({
      name: `Weird" <b>Name</b>`,
      description: `Has a </script> and a "quote" and a 'tick' in it.`,
    })
    const html = ssrHtml.renderProductMeta(distPath, product, 'en', 'https://wakeinthedream.com/product/test-tee')
    expect(html).not.toContain('<b>Name</b>')
    expect(html).toContain('Weird&quot; &lt;b&gt;Name&lt;/b&gt;')
    // The JSON-LD block must never contain a literal "</script>" sequence,
    // or the browser's HTML parser would close the <script> tag early.
    const scriptBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    for (const block of scriptBlocks) {
      expect(block[1]).not.toContain('</script>')
      // and it must still be valid, parseable JSON once unescaped
      expect(() => JSON.parse(block[1])).not.toThrow()
    }
  })

  it('does not corrupt output for a product name/description containing a literal "$" sequence that looks like a regex backreference', () => {
    // String.prototype.replace(pattern, replacementString) treats "$1",
    // "$2", "$&", "$$" etc. in a *string* replacement specially, even when
    // the search side never asked for that — this used to silently mangle
    // (or delete) product copy like "Save $1 Today" or "$2 Off This Week".
    const product = fakeProduct({
      name: 'Save $1 Today',
      description: 'Buy two, get $2 off — $$ well spent, $& for everyone, $`backtick$\' too.',
    })
    const html = ssrHtml.renderProductMeta(distPath, product, 'en', 'https://wakeinthedream.com/product/test-tee')
    expect(html).toContain('<title>Save $1 Today — WITD</title>')
    expect(html).toContain(
      'name="description" content="Buy two, get $2 off — $$ well spent, $&amp; for everyone, $`backtick$&#39; too."',
    )
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    const jsonLd = JSON.parse(match![1])
    expect(jsonLd.name).toBe('Save $1 Today')
    expect(jsonLd.description).toBe("Buy two, get $2 off — $$ well spent, $& for everyone, $`backtick$' too.")
  })
})

describe('renderGenericPageMeta', () => {
  it('adds only a self-referencing canonical link, leaving the rest of the template untouched', () => {
    const html = ssrHtml.renderGenericPageMeta(distPath, 'https://wakeinthedream.com/fr/shop')
    expect(html).toContain('<link rel="canonical" href="https://wakeinthedream.com/fr/shop" />')
    expect(html).toContain('<title>WITD — Wake In The Dream</title>')
  })
})
