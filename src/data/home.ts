// Which photo stands for each category in "Shop by Category". Chosen so the
// four tiles look like four different things: most fronts are a small black
// logo, so these use a back print, a light or colored garment, and so on. A category
// without an entry (or whose product has been removed) uses its first piece.
export const CATEGORY_COVERS: Record<string, { slug: string; color?: string; view: 'front' | 'back' }> = {
  'T-Shirts': { slug: 'only-now', color: 'Silver', view: 'back' },
  Hoodies: { slug: 'the-freedom-to-choose', view: 'back' },
  Sweatpants: { slug: 'garment-dyed-sweatpants', color: 'Ivory', view: 'front' },
  Accessories: { slug: 'sunwashed-trucker-cap', color: 'Bay/Tan', view: 'front' },
}

// "The Details": close crops of real product photos. Each caption states
// something checked against the supplier's catalog (see lib/garmentSpecs.ts).
// `x`/`y` is the point of the photo the crop is centred on, in percent.
export const DETAILS = [
  { id: 'weight', slug: 'ancient-dream', view: 'front', x: 50, y: 47, zoom: 2.1 },
  { id: 'back', slug: 'beyond-duality', view: 'back', x: 50, y: 33, zoom: 1.9 },
  { id: 'mark', slug: 'cuffed-beanie', view: 'front', x: 48, y: 96, zoom: 2.2 },
] as const
