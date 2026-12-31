import { productRepository } from '../data/productsDb.js'
import { asyncRouter } from '../lib/asyncRouter.js'
import { garmentPicture, leadPhoto, linkCard } from '../lib/sharePicture.js'
import { withFeaturedColor } from '../lib/merchandising.js'
import { loadMerchandising } from './merchandising.js'

const MAKERS = {
  'card.jpg': { make: linkCard, type: 'image/jpeg' },
  'garment.webp': { make: (base: string, distPath: string) => garmentPicture(base, distPath), type: 'image/webp' },
}
// Room for both files of every piece; each is well under 300 KB.
const KEEP = 160

export function createShareRouter(distPath: string) {
  const router = asyncRouter()
  // Promises, so that ten requests at once still mean one drawing.
  const made = new Map<string, Promise<Buffer>>()

  router.get('/share/:slug/:file', async (req, res) => {
    const maker = Object.hasOwn(MAKERS, req.params.file) && MAKERS[req.params.file as keyof typeof MAKERS]
    const merchandising = await loadMerchandising()
    const found = maker && (await productRepository.findBySlug(req.params.slug))
    const product = found && withFeaturedColor(found, merchandising)
    const base = product && product.visibility !== 'unlisted' && leadPhoto(product, merchandising)
    if (!maker || !base) return res.status(404).end()

    const key = `${req.params.file} ${base}`
    let picture = made.get(key)
    if (!picture) {
      picture = maker.make(base, distPath)
      made.set(key, picture)
      if (made.size > KEEP) made.delete(made.keys().next().value!)
    }
    try {
      const body = await picture
      res.setHeader('Content-Type', maker.type)
      res.setHeader('Cache-Control', 'public, max-age=86400')
      res.send(body)
    } catch (err) {
      made.delete(key)
      console.error('Could not make a picture to share', err)
      res.setHeader('Cache-Control', 'no-store')
      res.status(502).end()
    }
  })
  return router
}
