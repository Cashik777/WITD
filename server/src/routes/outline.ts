import { asyncRouter } from '../lib/asyncRouter.js'
import { wholeFrame } from '../lib/cutOut.js'
import { fetchOutline } from '../lib/r2.js'

export const outlineRouter = asyncRouter()

// Outlines of uploaded garments (see lib/cutOut.ts), passed on from the photo
// storage because a browser only accepts a mask from the site's own address.
outlineRouter.get('/outline/:file', async (req, res) => {
  const id = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.webp$/.exec(req.params.file)?.[1]
  if (!id) return res.status(404).end()
  const outline = await fetchOutline(id).catch(() => null)
  res.setHeader('Content-Type', 'image/webp')
  if (outline) {
    // An outline never changes: a new photo gets a new id.
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    return res.send(outline)
  }
  res.setHeader('Cache-Control', 'no-store')
  res.send(await wholeFrame())
})
