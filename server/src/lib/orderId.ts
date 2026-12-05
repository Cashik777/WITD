import { randomBytes } from 'crypto'

// Printful's external_id has an undocumented hard limit of 32 characters
// (see fulfillment/printfulExternalId.ts) — a standard v4 UUID is 36, which
// only fit after stripping its hyphens down to exactly 32, leaving zero
// margin for anything that ever needs to prefix or extend it. 24 lowercase
// hex characters (96 bits of entropy — astronomically collision-safe for
// any realistic order volume) fits with real headroom and needs no
// transformation at all: this id IS the Printful external_id, unchanged.
export function generateOrderId(): string {
  return randomBytes(12).toString('hex')
}
