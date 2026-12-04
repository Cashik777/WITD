// Printful's external_id has an undocumented hard limit of 32 characters —
// confirmed directly against the live API in a pre-launch audit (33+ chars
// returns 400 "Invalid External ID specified" with no mention of a length
// limit anywhere in Printful's docs). Our order ids are standard v4 UUIDs,
// 36 characters with hyphens, so every order submission would have failed
// outright. Stripping the hyphens gets to exactly 32 hex characters — still
// unique, still maps 1:1 back to the original UUID — and the webhook
// handler reverses it to look the order back up by its real id.
export function toPrintfulExternalId(orderId: string): string {
  return orderId.replace(/-/g, '')
}

const UUID_SEGMENT_LENGTHS = [8, 4, 4, 4, 12]

export function fromPrintfulExternalId(externalId: string): string {
  if (externalId.length !== 32) return externalId // not one of ours — let the caller's lookup just miss
  let i = 0
  return UUID_SEGMENT_LENGTHS.map((len) => {
    const segment = externalId.slice(i, i + len)
    i += len
    return segment
  }).join('-')
}
