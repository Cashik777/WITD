import { existsSync, readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import ARTWORK from '@/data/artwork.json'
import PRINTED from '@/data/printedWords.json'
import { THEMES } from './themes'

const locales = ['en', 'fr', 'de', 'es'].map((l) => JSON.parse(readFileSync(`src/i18n/locales/${l}.json`, 'utf8')))

describe('the prints themselves', () => {
  it('has a web picture for every side listed', () => {
    for (const [slug, sides] of Object.entries(ARTWORK)) {
      for (const side of Object.keys(sides)) expect(existsSync(`public/assets/artwork/${slug}-${side}.webp`), `${slug} ${side}`).toBe(true)
    }
  })

  it('has the printed words only for sides that exist', () => {
    for (const [slug, words] of Object.entries(PRINTED)) {
      const sides = Object.keys((ARTWORK as Record<string, object>)[slug] ?? {})
      for (const side of Object.keys(words)) expect(sides, slug).toContain(side)
    }
  })
})

describe('quiz results in the first person', () => {
  it('every idea speaks, in every language', () => {
    for (const all of locales) {
      for (const id of THEMES) {
        expect(all.quiz.iAm[id]?.name, id).toMatch(/\.$/)
        expect(all.quiz.iAm[id]?.line, id).toBeTruthy()
      }
    }
  })
})
