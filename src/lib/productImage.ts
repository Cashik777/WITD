// Product photos are stored ready-made in every size the site shows
// (scripts/migrate_product_images.cjs, server/src/lib/r2.ts). `base` is the
// path kept on the product, e.g. "/products/snake-catcher-tee/black-front".
// The sizes people look at come as WebP through the server, ready-made
// (server/src/lib/photoFile.ts builds the same addresses).
const WEBP_SIZES = ['400x500', '600x750', '900x1125', '1400x1750']
const KEY = /^(?:https:\/\/[a-z0-9-]+\.r2\.dev\/(uploads\/[\w-]+)|\/(products\/[\w-]+\/[\w-]+))$/

export function productImage(base: string, width: number, height: number): string {
  const size = `${width}x${height}`
  const found = KEY.exec(base)
  // The little photos of uploads too: their storage answers slowly.
  if (found && (WEBP_SIZES.includes(size) || (found[1] && size === '96x120'))) return `/api/photo/${found[1] ?? found[2]}-${size}.webp`
  return `${base}-${size === '900x1125' ? '1400x1750' : size}.jpg`
}

// The same photo in several widths, for the browser to choose from.
export function photoSrcSet(base: string, ...widths: number[]): string {
  return widths.map((w) => `${productImage(base, w, (w * 5) / 4)} ${w}w`).join(', ')
}
