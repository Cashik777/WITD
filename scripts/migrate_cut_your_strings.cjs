// One-off migration for the "Cut Your Own Strings" design (archives 87/88/89)
// — same approach as migrate_product_images.cjs: process Printful's raw
// mockup exports locally into public/products/<slug>/, so Vite bundles them
// and express.static(dist) serves them, no R2/admin-upload round trip needed.
const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const DOWNLOADS = 'C:/Users/Dgello/Downloads'
const OUT_DIR = path.join(__dirname, '..', 'public', 'products')
const BG = '#151412'

const SIZES = [
  [400, 500],
  [600, 750],
  [900, 1200],
  [1400, 1750],
  [200, 240],
  [180, 210],
  [112, 140],
  [96, 120],
]

const ARCHIVES = {
  87: { slug: 'cut-your-own-strings-heavyweight-tee', prefix: 'unisex-heavyweight-freestyler-t-shirt' },
  88: { slug: 'cut-your-own-strings-oversized-faded-tee', prefix: 'mens-oversized-faded-t-shirt' },
  89: { slug: 'cut-your-own-strings-organic-high-neck-tee', prefix: 'unisex-organic-oversized-high-neck-blaster-2\\.0-t-shirt' },
}

async function run() {
  const report = []
  const manifest = {}

  for (const [n, { slug, prefix }] of Object.entries(ARCHIVES)) {
    const dir = path.join(DOWNLOADS, `archive (${n})`)
    const files = fs.readdirSync(dir)
    const re = new RegExp(`^${prefix}-(.+)-(front|back|left)-[a-f0-9]+\\.png$`, 'i')

    const byColor = {}
    for (const f of files) {
      const m = f.match(re)
      if (!m) continue
      const [, colorSlug, view] = m
      if (view === 'left') continue
      byColor[colorSlug] = byColor[colorSlug] || {}
      byColor[colorSlug][view] = path.join(dir, f)
    }

    const outProductDir = path.join(OUT_DIR, slug)
    fs.mkdirSync(outProductDir, { recursive: true })
    manifest[slug] = { colors: {} }

    for (const [colorSlug, views] of Object.entries(byColor)) {
      for (const view of ['front', 'back']) {
        const src = views[view]
        if (!src) continue
        for (const [w, h] of SIZES) {
          const outPath = path.join(outProductDir, `${colorSlug}-${view}-${w}x${h}.jpg`)
          await sharp(src)
            .trim()
            .flatten({ background: BG })
            .resize(w, h, { fit: 'contain', background: BG })
            .jpeg({ quality: 82 })
            .toFile(outPath)
        }
      }
      manifest[slug].colors[colorSlug] = {
        front: views.front ? `/products/${slug}/${colorSlug}-front` : null,
        back: views.back ? `/products/${slug}/${colorSlug}-back` : null,
      }
      report.push(`OK: ${slug} / ${colorSlug} (front=${!!views.front} back=${!!views.back})`)
    }
  }

  fs.writeFileSync(path.join(__dirname, '_cut_your_strings_manifest.json'), JSON.stringify(manifest, null, 2))
  console.log(report.join('\n'))
  console.log(`\nDone. ${report.length} color entries processed.`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
