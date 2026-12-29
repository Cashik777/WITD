import { productImage } from './productImage'

// Mirrored by CARD_PHOTO in server/src/lib/ssrRouteHandler.ts.
const SIZES = '(min-width: 1440px) 330px, (min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw'

export function cardImage(base: string) {
  return {
    src: productImage(base, 600, 750),
    srcSet: `${productImage(base, 400, 500)} 400w, ${productImage(base, 600, 750)} 600w`,
    sizes: SIZES,
  }
}

// The one large garment a quiz result opens with.
export function stageImage(base: string) {
  return {
    src: productImage(base, 600, 750),
    srcSet: `${productImage(base, 600, 750)} 600w, ${productImage(base, 1400, 1750)} 1400w`,
    sizes: '(min-width: 1024px) 520px, 300px',
  }
}

// For a photo about to appear: it is then there from the first moment.
export function preload({ src, srcSet, sizes }: { src: string; srcSet: string; sizes: string }) {
  const img = new Image()
  img.sizes = sizes
  img.srcset = srcSet
  img.src = src
}
