import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HELP_SECTIONS } from '@/data/help'
import { plainPages, plainSpecs } from './plainPages'

const texts = (locale: string) => JSON.parse(readFileSync(`src/i18n/locales/${locale}.json`, 'utf8'))

describe.each(['en', 'fr', 'de', 'es'])('pages without scripts, in %s', (locale) => {
  it('say everything, with every figure filled in', () => {
    const pages = plainPages(texts(locale))
    expect(Object.keys(pages)).toEqual(['', 'about', 'help', 'community', 'privacy', 'terms'])
    const all = JSON.stringify(pages)
    expect(all).not.toMatch(/\{\{|undefined/)
    expect(pages.help).toHaveLength(HELP_SECTIONS.flatMap((s) => s.items).length + 1)
    expect(JSON.stringify(pages.help)).toContain('CA$150')
    expect(JSON.stringify(pages.terms)).toContain('CA$30')
  })

  it('name the fabric of a piece, and the colors made of another one', () => {
    const specs = plainSpecs(texts(locale))
    expect(specs['ancient-dream'].join(' ')).toMatch(/80% .*20% .*500 g/)
    expect(specs['witd-hoodie'].some((line) => line.startsWith('Grey Heather: 52%'))).toBe(true)
  })
})
