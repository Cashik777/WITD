import type { FulfillmentProvider, FulfillmentOrderResult, FulfillmentTracking } from './FulfillmentProvider.js'
import type { Order } from '../../models/Order.js'
import { productRepository } from '../../data/productsDb.js'
import { variantKey } from '../../models/Product.js'
import { toPrintfulExternalId } from './printfulExternalId.js'

const API_BASE = 'https://api.printful.com'

// Real Printful integration, gated entirely behind PRINTFUL_API_KEY /
// PRINTFUL_STORE_ID. With no key set, this provider is simply never
// selected (see index.ts in this folder) — MockProvider is used instead.
export class PrintfulProvider implements FulfillmentProvider {
  name = 'printful' as const
  private apiKey: string
  private storeId: string

  constructor(apiKey: string, storeId: string) {
    this.apiKey = apiKey
    this.storeId = storeId
  }

  private headers() {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'X-PF-Store-Id': this.storeId,
      'Content-Type': 'application/json',
    }
  }

  async createOrder(order: Order): Promise<FulfillmentOrderResult> {
    if (!this.apiKey) {
      throw new Error('Printful is not fully configured — missing API credentials.')
    }

    // sync_variant_id (not the generic catalog variant_id) — these come from
    // OUR store's synced products in Printful, which is where the actual
    // WITD print designs live. Looked up per line item via
    // product.providerVariantMappings, keyed by "<color>-<size>" (see
    // variantKey in models/Product.ts). Missing a mapping throws rather than
    // silently submitting a malformed/wrong-design order to a live account.
    const items = await Promise.all(
      order.items.map(async (item) => {
        const product = await productRepository.findById(item.productId)
        const syncVariantId = product?.providerVariantMappings[variantKey(item.color, item.size)]
        if (!syncVariantId) {
          throw new Error(
            `No Printful variant mapping for "${item.name}" (${item.color}/${item.size}) — set it in the admin panel before this order can be fulfilled.`
          )
        }
        return { sync_variant_id: Number(syncVariantId), quantity: item.quantity }
      })
    )

    // Printful's `recipient` fields are named differently from our own
    // ShippingAddress model (address1/zip/state_code/country_code, not
    // line1/postalCode/state/country) — confirmed directly against the live
    // API in the same audit: posting our field names as-is gets back 400
    // "Address line 1 cannot be blank" every time, since Printful never
    // recognizes line1/postalCode/state/country at all.
    const addr = order.shippingAddress
    const recipient = addr && {
      name: addr.name,
      address1: addr.line1,
      address2: addr.line2,
      city: addr.city,
      state_code: addr.state,
      country_code: addr.country,
      zip: addr.postalCode,
    }

    // confirm=true (a query param, not a body field — see Printful's own
    // API reference) skips the draft phase and charges this store's
    // Printful billing on submission. Without it, POST /orders creates an
    // unconfirmed draft: not charged, not sent to production, and sitting
    // there until something explicitly calls POST /orders/{id}/confirm —
    // which nothing in this codebase did. Caught in a pre-launch audit:
    // every paid order would have sat in limbo on Printful's side forever,
    // with the customer already charged and emailed a confirmation.
    const res = await fetch(`${API_BASE}/orders?confirm=true`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        // Printful's external_id has an undocumented 32-character hard
        // limit (also confirmed live). Current order ids (lib/orderId.ts)
        // are 24 hex characters, well under it — this call is a no-op for
        // them. Kept for any order placed before that change, whose
        // 36-character UUID id still needs its hyphens stripped to fit.
        // See printfulExternalId.ts for the reverse map the webhook
        // handler uses to find the order back by its real id.
        external_id: toPrintfulExternalId(order.id),
        recipient,
        items,
      }),
    })

    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Printful order creation failed (${res.status}): ${body}`)
    }

    const data = (await res.json()) as { result: { id: number; status: string } }

    // Printful's own docs call out an edge case: an order can still come
    // back as `draft` even with confirm=true (an asynchronous cost-
    // calculation hold). That is not "submitted" — surfacing it as a
    // failure gets it into the admin orders list for manual attention
    // instead of silently sitting unconfirmed and never produced.
    if (data.result.status === 'draft') {
      throw new Error(
        `Printful order ${data.result.id} came back as draft despite confirm=true — needs manual confirmation in the Printful dashboard.`
      )
    }

    return { fulfillmentOrderId: String(data.result.id), status: 'submitted' }
  }

  async getOrder(fulfillmentOrderId: string): Promise<FulfillmentTracking> {
    const res = await fetch(`${API_BASE}/orders/${fulfillmentOrderId}`, { headers: this.headers() })
    if (!res.ok) throw new Error(`Printful getOrder failed (${res.status})`)
    const data = (await res.json()) as { result: { status: string; shipments?: { tracking_number: string; tracking_url: string }[] } }
    const shipment = data.result.shipments?.[0]
    return {
      status: data.result.status,
      trackingNumber: shipment?.tracking_number ?? null,
      trackingUrl: shipment?.tracking_url ?? null,
    }
  }

  async cancelOrder(fulfillmentOrderId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/orders/${fulfillmentOrderId}`, {
      method: 'DELETE',
      headers: this.headers(),
    })
    if (!res.ok) throw new Error(`Printful cancelOrder failed (${res.status})`)
  }

  async getTracking(fulfillmentOrderId: string): Promise<FulfillmentTracking> {
    return this.getOrder(fulfillmentOrderId)
  }
}
