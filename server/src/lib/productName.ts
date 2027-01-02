import type { Product } from '../models/Product.js'

// Six pieces were saved in capitals, the other 54 as ordinary titles. They are
// shown like the rest; what is stored, and the name in Printful, stay as they
// are. Only these exact words: a name somebody types in capitals later is kept.
const TITLES: Record<string, string> = Object.fromEntries(
  [
    'Unbound', 'Libéré', 'Entfesselt', 'Desatado',
    'The One', "L'Unique", 'Der Eine', 'El Único',
    'The Golden Rule', "La Règle d'Or", 'Die Goldene Regel', 'La Regla de Oro',
    'Oneness', 'Unité', 'Einssein', 'Unidad',
    'No Limits', 'Sans Limites', 'Keine Grenzen', 'Sin Límites',
    'Ancient Dream', 'Rêve Ancien', 'Uralter Traum', 'Sueño Ancestral',
  ].map((title) => [title.toUpperCase(), title])
)

const readable = (name: string) => TITLES[name] ?? name

export function withReadableNames(product: Product): Product {
  const translations = product.translations && Object.fromEntries(
    Object.entries(product.translations).map(([locale, text]) => [locale, text?.name ? { ...text, name: readable(text.name) } : text])
  )
  return { ...product, name: readable(product.name), ...(translations && { translations }) }
}
