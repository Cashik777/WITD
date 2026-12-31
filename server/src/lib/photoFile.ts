// Where a page finds a product photo. The three sizes people look at come as
// WebP through routes/photo.ts, about a third lighter than the stored JPG; the
// little ones aren't worth it. Emails and link previews keep the JPG, which
// every program can open. The storefront builds the same addresses in
// src/lib/productImage.ts (compared in commerce.test.ts).
export const WEBP_SIZES = ['400x500', '600x750', '1400x1750']

// The part of a photo's path that says which one it is.
export function photoKey(base: string): string | null {
  return /^https:\/\/[a-z0-9-]+\.r2\.dev\/(uploads\/[\w-]+)$/.exec(base)?.[1] ?? /^\/(products\/[\w-]+\/[\w-]+)$/.exec(base)?.[1] ?? null
}

export function photoFile(base: string, size: string): string {
  const key = WEBP_SIZES.includes(size) && photoKey(base)
  return key ? `/api/photo/${key}-${size}.webp` : `${base}-${size}.jpg`
}
