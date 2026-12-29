import { afterEach, describe, expect, it, vi } from 'vitest'
import { QUIZ } from '@/lib/quiz'
import { shuffledLines } from './QuizMark'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('shuffledLines', () => {
  it('has every line exactly once, one per question', () => {
    for (let i = 0; i < 200; i++) {
      expect(shuffledLines().sort((a, b) => a - b)).toEqual(QUIZ.map((_, n) => n))
    }
  })

  it('lets any line come first', () => {
    const first = new Set(Array.from({ length: 500 }, () => shuffledLines()[0]))
    expect(first.size).toBe(QUIZ.length)
  })
})
