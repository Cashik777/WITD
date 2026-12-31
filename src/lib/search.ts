import type { Product } from '@/types/product'
import type { Locale } from './locale'
import { colorFamilies } from './colorFamilies'
import { productThemes, type ThemeId } from './themes'
import PRINTED from '@/data/printedWords.json'

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')

// What people call things, in the four languages of the shop, mapped to words
// the catalog itself uses. Longer phrases first.
const SYNONYMS: [RegExp, string][] = (
  [
    ['sweat a capuche|sweats a capuche|sudadera con capucha|hooded sweatshirt|kapuzenpullover|kapuzenpulli|sweatshirt|sweater|sudaderas?|capuche|jumper|hoody|hoodies', 'hoodie'],
    ['t shirts?|tshirts?|t-shirts|tees?|shirts?|camisetas?', 't-shirt'],
    ['pantalon de jogging|jogginghosen?|joggers?|jogging|trousers|pants|pantalons?|pantalones|hosen?|sweatpant', 'sweatpants'],
    ['casquettes?|kappen?|gorras?|baseball cap|caps', 'cap'],
    ['bonnets?|mutzen?|gorros?|beanies', 'beanie'],
    ['gray|gris|grau', 'grey'],
    ['noire?s?|schwarz(e|er|es)?|negr[oa]s?', 'black'],
    ['blanche?s?|blanc|weiss(e|er|es)?|blanc[oa]s?', 'white'],
    ['heavy|lourd|schwer|pesad[oa]', 'heavyweight'],
    ['embroidery|brode|broderie|bestickt|bordad[oa]', 'embroidered'],
  ] as [string, string][]
).map(([from, to]) => [new RegExp(`(^|\\s)(?:${from})(?=\\s|$)`, 'g'), to])

function normalizeQuery(query: string): string[] {
  let q = plain(query).trim()
  for (const [from, to] of SYNONYMS) q = q.replace(from, `$1${to}`)
  return q.split(/\s+/).filter(Boolean)
}

// How strongly a word speaks for a piece, by where it was found. A name beats
// a theme, a theme beats a passing mention in the description.
const startsWord = (text: string, word: string) => text.startsWith(word) || text.includes(` ${word}`) || text.includes(`-${word}`)

export function searchProducts(
  products: Product[],
  query: string,
  locale: Locale = 'en',
  // Theme names in the shopper's language; the English ids always work.
  themeNames: Partial<Record<ThemeId, string>> = {}
): Product[] {
  const words = normalizeQuery(query)
  if (words.length === 0) return []

  return products
    .map((p, order) => {
      const tr = locale !== 'en' ? p.translations?.[locale] : undefined
      const name = plain([p.name, tr?.name].filter(Boolean).join(' '))
      const kind = plain([p.category, p.category.replace(/s$/, ''), p.collection, ...(p.collections ?? [])].join(' '))
      const ideas = plain(productThemes(p).flatMap((id) => [id, themeNames[id] ?? '']).join(' '))
      const extra = plain([...p.colors, ...p.colors.flatMap(colorFamilies), ...p.tags].join(' '))
      const text = plain([p.description, p.idea, tr?.description, tr?.idea].filter(Boolean).join(' '))

      // The words on the garment itself, as printed (always English).
      const printed = plain(Object.values((PRINTED as Record<string, Record<string, string>>)[p.slug] ?? {}).join(' '))

      let score = 0
      for (const word of words) {
        const found =
          (startsWord(name, word) ? 100 : name.includes(word) ? 60 : 0) ||
          (startsWord(kind, word) ? 40 : 0) ||
          (startsWord(ideas, word) ? 30 : 0) ||
          (startsWord(extra, word) ? 15 : 0) ||
          (startsWord(printed, word) ? 12 : 0) ||
          (startsWord(text, word) ? 5 : text.includes(word) ? 2 : 0)
        // Every word has to lead somewhere, or "black cap" would show everything black.
        if (!found) return { p, order, score: 0 }
        score += found
      }
      if (name.startsWith(words.join(' '))) score += 50
      // Somebody typing a line they read on a back means that piece.
      const phrase = plain(query).replace(/[^a-z0-9]+/g, ' ').trim()
      // Two words can be a coincidence ("the one"); three or more hardly are.
      if (words.length > 1 && printed.replace(/[^a-z0-9]+/g, ' ').includes(phrase)) score += words.length > 2 ? 150 : 30
      return { p, order, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((entry) => entry.p)
}
