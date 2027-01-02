import { describe, expect, it } from 'vitest'
import type { Product } from '../models/Product.js'
import { withReadableNames } from './productName.js'

const piece = (name: string, translations?: object) => ({ id: 'x', name, translations }) as unknown as Product

describe('names saved in capitals', () => {
  it('are shown like the other names, in every language', () => {
    const p = withReadableNames(piece('THE GOLDEN RULE', { fr: { name: "LA RÈGLE D'OR", idea: 'i' }, de: { name: 'DIE GOLDENE REGEL' } }))
    expect(p.name).toBe('The Golden Rule')
    expect(p.translations).toEqual({ fr: { name: "La Règle d'Or", idea: 'i' }, de: { name: 'Die Goldene Regel' } })
  })
  it('leaves every other name alone', () => {
    expect(withReadableNames(piece('WITD')).name).toBe('WITD')
    expect(withReadableNames(piece('Who Watches Whom?'))).toEqual({ id: 'x', name: 'Who Watches Whom?' })
  })
})
