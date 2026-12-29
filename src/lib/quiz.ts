import type { Product } from '@/types/product'
import { slugify } from './catalogUrl'
import { THEMES, productsForTheme, type ThemeId } from './themes'

// Which piece is yours. The answers settle two things: an idea (one of the
// THEMES) and a kind of garment to wear it on. Each answer adds the points
// written next to it; the most points win, and a tie goes to whichever was
// reached by the later answer. Nothing is stored or sent anywhere except an
// anonymous "someone finished, result X" count.
//
// Wording lives in the translation files as quiz.questions.<id>.title and
// quiz.questions.<id>.<answer>. To change the quiz, edit this list and those.
// QuizMark draws one line per question, so it has as many lines as this list.
export const WEAR = ['hoodies', 't-shirts', 'sweatpants', 'accessories'] as const
export type WearId = (typeof WEAR)[number]

export function isWear(value: string | null | undefined): value is WearId {
  return !!value && (WEAR as readonly string[]).includes(value)
}

export interface QuizQuestion {
  id: string
  answers: { id: string; points?: Partial<Record<ThemeId, number>>; wear?: Partial<Record<WearId, number>> }[]
}

export const QUIZ: QuizQuestion[] = [
  {
    id: 'morning',
    answers: [
      { id: 'a', points: { awakening: 2, consciousness: 1 } },
      { id: 'b', points: { time: 2, balance: 1 } },
      { id: 'c', points: { freedom: 2, transformation: 1 } },
      { id: 'd', points: { observer: 2, unity: 1 } },
    ],
  },
  {
    id: 'crowd',
    answers: [
      { id: 'a', points: { observer: 2, illusion: 1 } },
      { id: 'b', points: { unity: 2, consciousness: 1 } },
      { id: 'c', points: { choice: 2, freedom: 1 } },
      { id: 'd', points: { illusion: 2, awakening: 1 } },
    ],
  },
  {
    id: 'evening',
    answers: [
      { id: 'a', wear: { sweatpants: 2, hoodies: 1 } },
      { id: 'b', wear: { hoodies: 2, accessories: 1 } },
      { id: 'c', wear: { 't-shirts': 2, hoodies: 1 } },
      { id: 'd', wear: { accessories: 2, 't-shirts': 1 } },
    ],
  },
  {
    id: 'door',
    answers: [
      { id: 'a', points: { freedom: 2, choice: 1 } },
      { id: 'b', points: { illusion: 2, observer: 1 } },
      { id: 'c', points: { transformation: 2, awakening: 1 } },
      { id: 'd', points: { balance: 2, time: 1 } },
    ],
  },
  {
    id: 'mistake',
    answers: [
      { id: 'a', points: { transformation: 2, time: 1 } },
      { id: 'b', points: { choice: 2, consciousness: 1 } },
      { id: 'c', points: { balance: 2, observer: 1 } },
      { id: 'd', points: { awakening: 2, illusion: 1 } },
    ],
  },
  {
    id: 'notice',
    answers: [
      { id: 'a', wear: { hoodies: 2, 't-shirts': 1 } },
      { id: 'b', wear: { 't-shirts': 2, hoodies: 1 } },
      { id: 'c', wear: { accessories: 2, 't-shirts': 1 } },
      { id: 'd', wear: { sweatpants: 2, hoodies: 1 } },
    ],
  },
  {
    id: 'others',
    answers: [
      { id: 'a', points: { unity: 2, balance: 1 } },
      { id: 'b', points: { freedom: 2, choice: 1 } },
      { id: 'c', points: { consciousness: 2, unity: 1 } },
      { id: 'd', points: { time: 2, transformation: 1 } },
    ],
  },
]

function winner<T extends string>(ids: readonly T[], answers: string[], pointsOf: (a: QuizQuestion['answers'][number]) => Partial<Record<T, number>> | undefined): T {
  const score = new Map(ids.map((id) => [id, { points: 0, last: -1 }]))
  QUIZ.forEach((question, i) => {
    const answer = question.answers.find((a) => a.id === answers[i])
    for (const [id, points] of Object.entries((answer && pointsOf(answer)) ?? {}) as [T, number][]) {
      const entry = score.get(id)!
      entry.points += points
      entry.last = i
    }
  })
  return [...score.entries()].sort((a, b) => b[1].points - a[1].points || b[1].last - a[1].last)[0][0]
}

export const scoreQuiz = (answers: string[]): ThemeId => winner(THEMES, answers, (a) => a.points)
export const scoreWear = (answers: string[]): WearId => winner(WEAR, answers, (a) => a.wear)

// The two shelves a result opens. First the answer itself: the right garment
// with the right idea on it. Sweatpants and hats carry only the mark, so for
// them it is all of those, and the idea comes in with the second shelf, which
// holds everything else made from it.
export function quizShelves(products: Product[], theme: ThemeId, wear?: WearId | null): { first: Product[]; more: Product[] } {
  const buyable = products.filter((p) => p.availability !== 'sold_out')
  const themed = productsForTheme(buyable, theme)
  const worn = buyable.filter((p) => slugify(p.category) === wear)
  const both = themed.filter((p) => worn.includes(p))
  const first = both.length > 0 ? both : worn.length > 0 ? worn : themed
  return { first, more: themed.filter((p) => !first.includes(p)) }
}
