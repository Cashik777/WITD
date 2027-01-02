import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'
import path from 'path'
import { PLACED_SLUGS, garmentSpec } from './src/lib/garmentSpecs'
import { plainPages, plainSpecs } from './src/lib/plainPages'
import { productThemes } from './src/lib/themes'

const LOCALES = ['en', 'fr', 'de', 'es']
// English category name (what the catalog stores) → its key in the files.
const CATEGORY_KEYS: Record<string, string> = {
  'T-Shirts': 'categoryTShirts',
  Hoodies: 'categoryHoodies',
  Sweatpants: 'categorySweatpants',
  Accessories: 'categoryAccessories',
}

// The server writes page titles and descriptions into the HTML that search
// engines and link previews read (server/src/lib/seo.ts). This hands it the
// storefront's own translations, so there is no second copy to keep in step.
function seoStrings(): Plugin {
  return {
    name: 'witd-seo-strings',
    apply: 'build',
    generateBundle() {
      // For the pictures of shared results (server/src/lib/sharePicture.ts).
      this.emitFile({
        type: 'asset',
        fileName: 'seo/photo-cuts.json',
        source: readFileSync(path.resolve(__dirname, 'src/data/photoCuts.json'), 'utf8'),
      })
      // What the server can't work out itself about each piece: its fabric
      // weight, for the title, and its ideas, for the lists of /meaning pages.
      this.emitFile({
        type: 'asset',
        fileName: 'seo/pieces.json',
        source: JSON.stringify(
          Object.fromEntries(
            PLACED_SLUGS.map((slug) => [slug, { gsm: garmentSpec({ slug, tags: [] })?.gsm, themes: productThemes({ slug, tags: [] }) }])
          )
        ),
      })
      for (const locale of LOCALES) {
        const all = JSON.parse(readFileSync(path.resolve(__dirname, `src/i18n/locales/${locale}.json`), 'utf8'))
        this.emitFile({
          type: 'asset',
          fileName: `seo/${locale}.json`,
          source: JSON.stringify({
            meta: all.meta,
            nav: { shop: all.nav.shop, meaning: all.nav.meaning, newDrop: all.nav.newDrop, help: all.nav.help, about: all.nav.about },
            themes: Object.fromEntries(
              Object.entries(all.themes as Record<string, { name: string; body: string }>).map(([id, { name, body }]) => [
                id,
                { name, body },
              ])
            ),
            shop: { title: all.shop.title, subtitle: all.shop.subtitle },
            categories: Object.fromEntries(Object.entries(CATEGORY_KEYS).map(([name, key]) => [name, all.filters[key]])),
            pages: plainPages(all),
            specs: plainSpecs(all),
            care: all.specs.care,
            quiz: {
              shareText: all.quiz.shareText,
              wear: Object.fromEntries(Object.entries(all.quiz.wear as Record<string, { as: string }>).map(([id, w]) => [id, w.as])),
            },
          }),
        })
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), seoStrings()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Changes far less often than the site's own code, so returning
        // visitors keep it cached across deploys.
        manualChunks: { vendor: ['react', 'react-dom', 'react-router-dom', 'i18next', 'react-i18next'] },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
  server: {
    port: 5173,
    proxy: {
      // Forwards ecommerce API calls to the backend in server/ during local dev.
      '/api': 'http://localhost:4242',
    },
  },
})
