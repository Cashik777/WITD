// Approximate hex per Printful colourway name, used to render small colour
// dots/swatches across the site. Names are Printful's own colour labels, not
// ours, so new products can introduce names not covered here — unmapped
// names fall back to a neutral grey rather than breaking. A handful of
// colourways (camo prints) aren't one colour at all — those map to an
// array of hexes instead of a single string; see swatchStyle() below.
// House rule (explicit): always exactly 2 colors for these, never more —
// on a small swatch dot, more than 2 wedges reads as a pie chart rather
// than a pattern, so pick the two most representative tones.
export const colorSwatch: Record<string, string | string[]> = {
  Black: '#141412',
  White: '#F4F2EC',
  'Off-White': '#E8E3D6',
  'Dark Stone': '#4A473F',
  Asphalt: '#4A4A4A',
  Ash: '#B1B0AC',
  'Heather Dust': '#E4CDB7',
  'Athletic Heather': '#B2B4B2',
  Silver: '#C9CACA',
  'Vintage White': '#F0EAD9',
  'Vintage Black': '#2B2B2B',
  'Dark Grey': '#3B3B3B',
  'Soft Cream': '#F3E9D7',
  Natural: '#E8DCC8',
  'Oxblood Black': '#381F22',
  'Solid White Blend': '#F3F3F3',
  // Everyday Sweatpants
  'Navy Blazer': '#1F2A44',
  Maroon: '#5B1F2B',
  'Charcoal Heather': '#4B4A48',
  'Military Green': '#4B5320',
  'Dusty Rose': '#C9A0A0',
  'Carbon Grey': '#4A4A4A',
  // Garment-Dyed Sweatpants
  Pepper: '#3A3634',
  Espresso: '#3C2A21',
  'Blue Jean': '#5B7A9D',
  Peachy: '#F0B090',
  Hydrangea: '#9FA8D1',
  Ivory: '#F2EDE1',
  // Distressed Dad Hat
  Navy: '#1F2A44',
  'Charcoal Grey': '#45443F',
  Khaki: '#C3B091',
  // Sunwashed Trucker Cap
  'Bay/Tan': '#8C9B8A',
  'Black/Tan': '#141412',
  'Blossom/Tan': '#E8B4C0',
  'Butter/Tan': '#F2D98A',
  'Crimson/Tan': '#8B2E2E',
  'Denim/Tan': '#5B7A9D',
  'Espresso/Tan': '#3C2A21',
  'Granite/Tan': '#6E6E6B',
  'Hydrangea/Tan': '#9FA8D1',
  'Ivory/Ivory': '#F2EDE1',
  // Cuffed Beanie
  'Heather Grey': '#8E8E8C',
  // Pigment-Dyed Sweatpants
  'Pigment Black': '#1A1917',
  'Pigment Alpine Green': '#4A5D45',
  'Pigment Maroon': '#5B2A2F',
  'Pigment Slate Blue': '#55657A',
  'Pigment Pink': '#D9A8A8',
  'Pigment Light Blue': '#9FB8CC',
  // WITD Hoodie
  'Charcoal Solid': '#3B3A38',
  Army: '#5A6650',
  'Storm Blue': '#4A5A6B',
  Sandstone: '#C2B192',
  'Grey Heather': '#9A9893',
  // Illusion of Knowing (Independent SS4500)
  Purple: '#482E81',
  'Alpine Green': '#304A3C',
  'Duck Camo': ['#2A2A2A', '#8C6450'],
  'Dusty Sage': '#C6C6AC',
  Bone: '#F2E5D4',
  // ANCIENT DREAM (Stanley/Stella Sculpter Heavyweight Hoodie)
  Stone: '#A79F88',
  // The Freedom to Choose (Stanley/Stella Chaser Vintage Garment-Dyed Hoodie)
  'G. Dyed Black Rock': '#1B1F20',
  'G. Dyed Blue Grey': '#676D83',
  'G. Dyed Misty Grey': '#878D89',
  'G. Dyed Blush': '#CCA39F',
  // Beyond the Known / Pure Intention / Elastic Reality / Self-Written /
  // Infinite Potential / Self in Others (Independent SS4500)
  'Black Camo': ['#1A1A18', '#3B3A35'],
  'Classic Navy': '#1B2A4A',
  Red: '#B5282A',
  'Forest Camo': ['#2E3B26', '#5C6B45'],
  'Gunmetal Heather': '#53575C',
  Peach: '#F3B88A',
  'Blue Aqua': '#5FB8C4',
  'Light Pink': '#E8B9C2',
  Mint: '#A8D5BA',
  // Heavyweight Freestyler Tee
  'Desert Dust': '#C7A17A',
  'French Navy': '#1D2A42',
  'Glazed Green': '#39473B',
  'Natural Raw': '#DCCFB0',
  // Oversized Faded Tee
  'Faded Black': '#3C3C39',
  'Faded Bone': '#E6DCC6',
  'Faded Coal': '#2B2B29',
  'Faded Eucalyptus': '#7E9284',
  'Faded Grey': '#8C8C87',
  'Faded Indigo': '#51607D',
  'Faded Khaki': '#B6A47D',
  'Faded White': '#ECE7DA',
}
