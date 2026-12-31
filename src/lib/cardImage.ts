import { photoSrcSet, productImage } from './productImage'

// Mirrored by CARD_PHOTO in server/src/lib/ssrRouteHandler.ts.
const SIZES = '(min-width: 1440px) 330px, (min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw'

export function cardImage(base: string) {
  return {
    src: productImage(base, 600, 750),
    srcSet: photoSrcSet(base, 400, 600),
    sizes: SIZES,
  }
}

// The one large garment a quiz result opens with.
export function stageImage(base: string) {
  return {
    src: productImage(base, 600, 750),
    srcSet: photoSrcSet(base, 600, 900, 1400),
    sizes: '(min-width: 1024px) 520px, 300px',
  }
}

// For a photo about to appear: it is then there from the first moment.
export function preload({ src, srcSet, sizes }: { src: string; srcSet: string; sizes: string }): Promise<unknown> {
  const img = new Image()
  const over = new Promise((resolve) => (img.onload = img.onerror = resolve))
  img.sizes = sizes
  img.srcset = srcSet
  img.src = src
  return over
}
