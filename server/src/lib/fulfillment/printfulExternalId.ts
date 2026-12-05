// Printful's external_id has an undocumented hard limit of 32 characters —
// confirmed directly against the live API in a pre-launch audit (33+ chars
// returns 400 "Invalid External ID specified" with no mention of a length
// limit anywhere in Printful's docs). New order ids (see lib/orderId.ts)
// are 24 hex characters with no hyphens, so this is a no-op for them —
// kept only so any order placed before that change (a standard v4 UUID,
// 36 characters with hyphens) still fulfills correctly: stripping hyphens
// gets those to exactly 32 hex characters, still unique, still mapping 1:1
// back to the original UUID.
export function toPrintfulExternalId(orderId: string): string {
  return orderId.replace(/-/g, '')
}

const UUID_SEGMENT_LENGTHS = [8, 4, 4, 4, 12]

// A current-format order id (24 chars) passes through unchanged here — only
// a legacy 32-char hyphen-stripped UUID gets reconstructed.
export function fromPrintfulExternalId(externalId: string): string {
  if (externalId.length !== 32) return externalId
  let i = 0
  return UUID_SEGMENT_LENGTHS.map((len) => {
    const segment = externalId.slice(i, i + len)
    i += len
    return segment
  }).join('-')
}
