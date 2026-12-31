// Where a page finds a product photo. The sizes people look at come as
// ready-made WebP through routes/photo.ts, about a third lighter than the JPG,
// and so do the little ones of uploads, whose storage answers slowly. Emails and link previews keep the JPG, which
// every program can open. The storefront builds the same addresses in
// src/lib/productImage.ts (compared in commerce.test.ts).
export const WEBP_SIZES = ['400x500', '600x750', '900x1125', '1400x1750']

// The part of a photo's path that says which one it is.
export function photoKey(base: string): string | null {
  return /^https:\/\/[a-z0-9-]+\.r2\.dev\/(uploads\/[\w-]+)$/.exec(base)?.[1] ?? /^\/(products\/[\w-]+\/[\w-]+)$/.exec(base)?.[1] ?? null
}

export function photoFile(base: string, size: string): string {
  const key = photoKey(base)
  if (key && (WEBP_SIZES.includes(size) || (size === '96x120' && key.startsWith('uploads/')))) return `/api/photo/${key}-${size}.webp`
  return `${base}-${size === '900x1125' ? '1400x1750' : size}.jpg`
}
