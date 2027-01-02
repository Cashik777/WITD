import { restockRepository } from '../data/restockDb.js'
import type { Product } from '../models/Product.js'
import { isEmailConfigured, sendRestockEmail } from './email.js'

const running = new Set<string>()

// Called after every save of a piece in the admin panel. Once it can be bought,
// everybody who asked gets one email and their address is deleted. An email
// that fails keeps its address, so the next save tries again.
export async function tellWaiting(product: Product): Promise<number> {
  if (!isEmailConfigured || running.has(product.id)) return 0
  if (product.visibility === 'unlisted' || !['in_stock', 'low_stock'].includes(product.availability)) return 0
  running.add(product.id)
  let sent = 0
  try {
    for (const { email, locale } of await restockRepository.waiting(product.id)) {
      try {
        await sendRestockEmail(email, product, locale)
        await restockRepository.remove(product.id, email)
        sent++
      } catch (err) {
        console.error(`Restock email for ${product.slug} failed:`, err)
      }
      // Resend takes two emails a second.
      await new Promise((resolve) => setTimeout(resolve, 550))
    }
  } finally {
    running.delete(product.id)
  }
  return sent
}
