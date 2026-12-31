import { asyncRouter } from '../lib/asyncRouter.js'
import { settingsRepository } from '../data/settingsDb.js'
import { DEFAULT_MERCHANDISING, normalizeMerchandising, publicMerchandising, type Merchandising } from '../lib/merchandising.js'

export const merchandisingRouter = asyncRouter()

export const MERCHANDISING_KEY = 'merchandising'

// The homepage must still open if this one lookup fails, so an outage here
// means "default layout", not an error page.
export async function loadMerchandising(): Promise<Merchandising> {
  try {
    return normalizeMerchandising(await settingsRepository.get(MERCHANDISING_KEY))
  } catch (err) {
    console.error('Could not read merchandising settings, using defaults', err)
    return DEFAULT_MERCHANDISING
  }
}

merchandisingRouter.get('/merchandising', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600')
  res.json({ merchandising: publicMerchandising(await loadMerchandising()) })
})
