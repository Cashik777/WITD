import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import en from '@/i18n/locales/en.json'
import { SERVER_MESSAGES, serverMessage } from './serverMessage'

const read = (file: string) => readFileSync(new URL(`../../server/src/${file}`, import.meta.url), 'utf8')

describe('what the server says, in the language of the shopper', () => {
  it('knows every answer an account can give', () => {
    const said = [...read('routes/account.ts').matchAll(/error: '([^']+)'(?!, verificationRequired)/g)].map((m) => m[1])
    expect(said.length).toBeGreaterThan(10)
    expect(said.filter((text) => !(text in SERVER_MESSAGES))).toEqual([])
  })

  it('only maps sentences the server still says, to words that exist', () => {
    const server = read('routes/account.ts') + read('routes/checkout.ts')
    for (const [text, key] of Object.entries(SERVER_MESSAGES)) {
      expect(server, text).toContain(text)
      expect(en.serverMessages, text).toHaveProperty(key)
    }
  })

  it('has words for every reason a checkout can be refused', () => {
    const codes = [...(read('routes/checkout.ts') + read('lib/couponValidation.ts')).matchAll(/(?:code: |, )'([a-z][A-Za-z]+)'(?=[ ,)}])/g)].map((m) => m[1])
    expect(codes).toContain('soldOut')
    for (const code of codes.filter((c) => /^(coupon|sold|gone|quantity|variant|failed|email$|emptyCart|tooMany)/.test(c)))
      expect(en.checkout.errors, code).toHaveProperty(code)
  })

  it('never shows an unknown answer as it is', () => {
    expect(serverMessage((k) => k, 'relation "customers" does not exist')).toBe('serverMessages.unknown')
    expect(serverMessage((k) => k, undefined)).toBe('serverMessages.unknown')
  })
})
