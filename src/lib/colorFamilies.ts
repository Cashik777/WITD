import { colorSwatch } from './colorSwatch'

// Suppliers name colours their own way ("Bay/Tan", "G. Dyed Misty Grey"), and
// 65 such names make a useless filter. The catalog filter uses these families
// instead. The exact supplier name is untouched everywhere else: on the
// product page, in the cart, and in the order sent to fulfilment.
export const COLOR_FAMILIES = [
  'black',
  'white',
  'grey',
  'beige',
  'brown',
  'blue',
  'green',
  'red',
  'pink',
  'purple',
  'yellow',
  'orange',
  'camo',
  'multicolor',
] as const
export type ColorFamily = (typeof COLOR_FAMILIES)[number]

const MEMBERS: Partial<Record<ColorFamily, string[]>> = {
  black: ['Black', 'Vintage Black', 'Oxblood Black', 'Pigment Black', 'G. Dyed Black Rock', 'Black/Tan', 'Faded Black', 'Faded Coal'],
  white: ['White', 'Off-White', 'Vintage White', 'Solid White Blend', 'Ivory', 'Ivory/Ivory', 'Faded White'],
  grey: [
    'Dark Stone', 'Asphalt', 'Ash', 'Athletic Heather', 'Silver', 'Dark Grey', 'Charcoal Heather', 'Carbon Grey',
    'Charcoal Grey', 'Granite/Tan', 'Heather Grey', 'Charcoal Solid', 'Grey Heather', 'Gunmetal Heather',
    'G. Dyed Misty Grey', 'G. Dyed Blue Grey', 'Pepper', 'Faded Grey',
  ],
  beige: [
    'Natural', 'Soft Cream', 'Bone', 'Heather Dust', 'Khaki', 'Sandstone', 'Stone', 'Natural Raw', 'Desert Dust',
    'Faded Bone', 'Faded Khaki',
  ],
  brown: ['Espresso', 'Espresso/Tan'],
  blue: [
    'Navy Blazer', 'Blue Jean', 'Navy', 'Denim/Tan', 'Pigment Slate Blue', 'Pigment Light Blue', 'Storm Blue',
    'Classic Navy', 'Blue Aqua', 'G. Dyed Blue Grey', 'French Navy', 'Faded Indigo', 'Hydrangea', 'Hydrangea/Tan',
  ],
  green: [
    'Military Green', 'Bay/Tan', 'Pigment Alpine Green', 'Army', 'Alpine Green', 'Dusty Sage', 'Mint', 'Glazed Green',
    'Faded Eucalyptus',
  ],
  red: ['Maroon', 'Crimson/Tan', 'Pigment Maroon', 'Red'],
  pink: ['Dusty Rose', 'Blossom/Tan', 'Pigment Pink', 'G. Dyed Blush', 'Light Pink'],
  purple: ['Purple', 'Hydrangea', 'Hydrangea/Tan'],
  yellow: ['Butter/Tan'],
  orange: ['Peachy', 'Peach'],
  camo: ['Duck Camo', 'Black Camo', 'Forest Camo'],
}

const BY_NAME = new Map<string, ColorFamily[]>()
for (const [family, names] of Object.entries(MEMBERS) as [ColorFamily, string[]][]) {
  for (const name of names) BY_NAME.set(name, [...(BY_NAME.get(name) ?? []), family])
}

// A colour added later through the admin panel still has to land somewhere
// sensible before anyone lists it above: go by what it is called, then by its
// swatch.
function guess(color: string): ColorFamily[] {
  const lower = color.toLowerCase()
  if (lower.includes('camo')) return ['camo']
  const named = COLOR_FAMILIES.filter((f) => new RegExp(`\\b${f}\\b`).test(lower.replace('gray', 'grey')))
  if (named.length > 0) return named
  if (lower.includes('navy')) return ['blue']
  if (/heather|charcoal/.test(lower)) return ['grey']

  const hex = colorSwatch[color]
  if (typeof hex !== 'string') return ['multicolor']
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const spread = max - min
  if (max < 0.2) return ['black']
  if (spread < 0.08) return [min > 0.88 ? 'white' : 'grey']
  const hue = (max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4) * 60
  if (hue < 20 || hue >= 340) return ['red']
  if (hue < 45) return [max > 0.7 ? 'beige' : 'brown']
  if (hue < 70) return ['yellow']
  if (hue < 170) return ['green']
  if (hue < 255) return ['blue']
  if (hue < 300) return ['purple']
  return ['pink']
}

export function colorFamilies(color: string): ColorFamily[] {
  return BY_NAME.get(color) ?? guess(color)
}

export const FAMILY_SWATCH: Record<ColorFamily, string> = {
  black: '#141412',
  white: '#F4F2EC',
  grey: '#8E8E8C',
  beige: '#D8C8A8',
  brown: '#5A3F2E',
  blue: '#3E587C',
  green: '#55684E',
  red: '#8E2A2D',
  pink: '#DBA9AE',
  purple: '#5B4390',
  yellow: '#E6C872',
  orange: '#E89B66',
  camo: 'linear-gradient(135deg, #2E3B26 0 34%, #8C6450 34% 62%, #1A1A18 62%)',
  multicolor: 'linear-gradient(135deg, #8E2A2D 0 34%, #3E587C 34% 67%, #55684E 67%)',
}
