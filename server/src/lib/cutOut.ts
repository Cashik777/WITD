import sharp from 'sharp'

// The outline of a garment, taken from the transparent background its mockup
// was exported with. Same frame as the 4:5 photos, so the two line up.
const W = 1000
const H = 1250

// Null for a photo with a background of its own, which has nothing to cut.
export async function cutOut(image: Buffer): Promise<Buffer | null> {
  const { hasAlpha } = await sharp(image).metadata()
  if (!hasAlpha) return null
  const clear = { r: 0, g: 0, b: 0, alpha: 0 }

  // Small copy: enough to tell a cut-out from an ordinary photo.
  const w = 200
  const h = 250
  const small = await sharp(image).resize(w, h, { fit: 'contain', background: clear }).ensureAlpha().raw().toBuffer()
  const { width = w, height = h } = await sharp(image).metadata()
  const scale = Math.min(w / width, h / height)
  const frame = width * scale * height * scale
  let covered = 0
  for (let i = 3; i < small.length; i += 4) if (small[i] > 200) covered++
  // Even a boxy tee leaves a good part of its frame empty.
  if (covered === 0 || covered / frame > 0.97) return null

  // Steeper than the original edge and a hair inside it: that leaves out soft
  // shadows and the pixels already mixed with the dark background.
  // Two passes, because sharp leaves an alpha channel out of linear().
  const edge = await sharp(image)
    .resize(W, H, { fit: 'contain', background: clear })
    .ensureAlpha()
    .extractChannel('alpha')
    .raw()
    .toBuffer()
  const alpha = await sharp(edge, { raw: { width: W, height: H, channels: 1 } })
    .blur(1)
    .linear(3, -330)
    .extractChannel(0)
    .raw()
    .toBuffer()
  return sharp({ create: { width: W, height: H, channels: 3, background: '#000' } })
    .joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } })
    .webp({ quality: 60, alphaQuality: 80 })
    .toBuffer()
}

// Stands in for an outline that cannot be loaded: it lets the whole photo
// through. A missing mask would hide the garment altogether.
export const wholeFrame = () =>
  sharp({ create: { width: 4, height: 5, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } }).webp().toBuffer()
