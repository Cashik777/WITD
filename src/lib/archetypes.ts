import type { LocalText } from './merchandising'
import type { ThemeId } from './themes'

// Characters a quiz result can be given on top of its idea, e.g.
//   observer: { name: { en: 'The Observer' }, line: { en: 'I notice what others pass by.' } }
// None is switched on: the quiz answers with an idea and a garment, and which
// character belongs to which idea is for the owner to decide. Adding an entry
// is enough for it to appear on the result and on the shared pictures; the
// scoring in quiz.ts and links already shared stay as they are.
export interface Archetype {
  name: LocalText
  line: LocalText
}

export const ARCHETYPES: Partial<Record<ThemeId, Archetype>> = {}
