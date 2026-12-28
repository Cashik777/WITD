import { asyncRouter } from '../lib/asyncRouter.js'
import { categoryRepository } from '../data/categoriesDb.js'

export const categoriesRouter = asyncRouter()

categoriesRouter.get('/categories', async (_req, res) => {
  const categories = await categoryRepository.findAll()
  res.json({ categories })
})
