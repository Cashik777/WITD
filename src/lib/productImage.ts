// Product photos are stored ready-made in every size the site shows
// (scripts/migrate_product_images.cjs, server/src/lib/r2.ts). `base` is the
// path kept on the product, e.g. "/products/snake-catcher-tee/black-front".
// The three sizes people look at come as WebP through the server
// (server/src/lib/photoFile.ts builds the same addresses).
const WEBP_SIZES = ['400x500', '600x750', '1400x1750']
const KEY = /^(?:https:\/\/[a-z0-9-]+\.r2\.dev\/(uploads\/[\w-]+)|\/(products\/[\w-]+\/[\w-]+))$/

export function productImage(base: string, width: number, height: number): string {
  const size = `${width}x${height}`
  const found = WEBP_SIZES.includes(size) ? KEY.exec(base) : null
  return found ? `/api/photo/${found[1] ?? found[2]}-${size}.webp` : `${base}-${size}.jpg`
}
