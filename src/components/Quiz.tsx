import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Backdrop } from './Backdrop'
import { QuizMark, shuffledLines } from './QuizMark'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { preload, stageImage } from '@/lib/cardImage'
import { cardPhotos } from '@/lib/productPhotos'
import { QUIZ, quizShelves, scoreQuiz, scoreWear } from '@/lib/quiz'
import { smoothly } from '@/lib/smoothly'
import { trackEvent } from '@/lib/track'

// How long the chosen answer stays on screen, so a tap is seen to land and
// the mark has time to gain its line.
const ANSWER_PAUSE = 380
const LAST_PAUSE = 900
// The next question fades in under the same finger. A tap this soon was meant
// for the previous one.
const SETTLE = 300

// The quiz and its result are laid out like a product page: the garment on the
// left, always in the same tile (Discover.tsx uses these too), words on the right.
export const STAGE = 'lg:grid lg:grid-cols-2 lg:gap-x-14 xl:gap-x-20 lg:items-center'
export const TILE = 'quiz-tile overflow-hidden lg:h-[clamp(460px,calc(100svh-190px),680px)]'
const ART = { slug: 'which-piece-is-yours', tags: [] }

// The whole quiz in one place, the same on the homepage and on /discover: a
// hoodie with an empty back, on which every answer draws a line of the mark.
// The photo is framed exactly like the hoodies in the shop, so in the change to
// the result the print seems to come up on it. Only the result is another page.
export function Quiz({ page = false }: { page?: boolean }) {
  const { t, path } = useLocale()
  const navigate = useNavigate()
  const { products } = useProducts()
  const [answers, setAnswers] = useState<string[]>([])
  const [order] = useState(shuffledLines)
  const [picked, setPicked] = useState<string | null>(null)
  const pause = useRef<number>()
  const moved = useRef(false)
  const readyAt = useRef(0)
  const stage = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const now = answers.length
  const Title = page ? 'h1' : 'h2'
  const Question = page ? 'h2' : 'h3'

  useEffect(() => () => window.clearTimeout(pause.current), [])

  useEffect(() => {
    if (!moved.current) return
    heading.current?.focus({ preventScroll: true })
    // On a phone the quiz is taller than the screen. Bring the garment and the
    // question to the top once; after that everything stays where it is. On a
    // computer this element has no box of its own, and nothing needs to move.
    const box = stage.current?.getBoundingClientRect()
    if (box?.height && (box.top < 60 || box.bottom > window.innerHeight)) stage.current?.scrollIntoView({ block: 'start' })
  }, [now])

  const answer = (id: string) => {
    if (picked || Date.now() < readyAt.current) return
    moved.current = true
    setPicked(id)
    if (now === 0) {
      trackEvent('quiz_started')
      import('@/pages/Discover').catch(() => {})
    }
    const next = [...answers, id]
    if (next.length < QUIZ.length) {
      pause.current = window.setTimeout(() => {
        setPicked(null)
        setAnswers(next)
        readyAt.current = Date.now() + SETTLE
      }, ANSWER_PAUSE)
      return
    }
    const theme = scoreQuiz(next)
    const wear = scoreWear(next)
    const lead = quizShelves(products, theme, wear).first[0]
    const photo = lead && cardPhotos(lead)[0]
    if (photo) preload(stageImage(photo.base))
    pause.current = window.setTimeout(() => {
      trackEvent('quiz_completed', theme)
      smoothly(() => navigate(path(`/discover?result=${theme}&wear=${wear}`)))
    }, LAST_PAUSE)
  }

  const drawn = now + (picked ? 1 : 0)
  const intro = t('quiz.intro', { count: QUIZ.length })

  return (
    <div className={STAGE}>
      <div className={`${page ? 'mb-4' : 'mb-7'} lg:mb-9 lg:col-start-2 lg:self-end`}>
        <Title className="font-display text-3xl md:text-5xl text-paper leading-tight text-balance">{t('quiz.title')}</Title>
        <p className={`mt-3 text-base text-paper/75 leading-relaxed max-w-lg ${page ? 'hidden lg:block' : ''}`}>{intro}</p>
      </div>

      <div ref={stage} className={`lg:contents ${page ? 'scroll-mt-32' : 'scroll-mt-4'}`}>
        <Backdrop art={ART} photo={null} className={`backdrop ${TILE} h-[200px] sm:h-[280px] lg:col-start-1 lg:row-start-1 lg:row-span-2`}>
          <span className="absolute inset-x-0 mx-auto top-[-52px] sm:top-[-80px] max-w-[420px] lg:top-0 lg:max-w-none lg:h-full aspect-[4/5]">
            <span className="cut-light">
              <img
                src="/assets/quiz/hoodie-1120.webp"
                srcSet="/assets/quiz/hoodie-600.webp 600w, /assets/quiz/hoodie-1120.webp 1120w"
                sizes="(min-width: 1024px) 520px, 420px"
                width={1120}
                height={1400}
                alt=""
                loading={page ? 'eager' : 'lazy'}
                className="w-full h-full object-contain photo-air"
              />
            </span>
            <QuizMark drawn={drawn} order={order} className="absolute left-1/2 top-[42%] w-[36%] -translate-x-1/2 -translate-y-1/2" />
          </span>
        </Backdrop>

        <div className="mt-5 lg:mt-0 lg:col-start-2 lg:self-start">
          <div className="flex items-baseline justify-between gap-6 text-sm text-paper/70">
            {/* A new element for every number: a browser that translates the page
                keeps showing the old text otherwise. */}
            <p key={now}>{t('quiz.progress', { current: now + 1, total: QUIZ.length })}</p>
            <button
              type="button"
              onClick={() => {
                if (picked) return
                moved.current = true
                setAnswers(answers.slice(0, -1))
              }}
              className={`-my-2.5 py-2.5 hover:text-paper underline underline-offset-4 transition-[opacity,visibility] duration-300 ${
                now > 0 ? '' : 'invisible opacity-0'
              }`}
            >
              {t('quiz.back')}
            </button>
          </div>

          {/* All questions share one cell, so the block is as tall as the longest
              of them and nothing below it moves. */}
          <div className="mt-3 grid items-start">
            {QUIZ.map((question, i) => (
              <div
                key={question.id}
                className={`quiz-question [grid-area:1/1] ${i === now ? '' : i < now ? 'quiz-past' : 'quiz-next'}`}
              >
                <Question
                  ref={i === now ? heading : undefined}
                  tabIndex={-1}
                  className="font-display text-2xl md:text-[1.75rem] text-paper leading-tight text-balance outline-none"
                >
                  {t(`quiz.questions.${question.id}.title`)}
                </Question>
                <ul className="mt-4 md:mt-5 grid gap-2">
                  {question.answers.map((a) => {
                    const chosen = i === now ? picked === a.id : answers[i] === a.id
                    return (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => i === now && answer(a.id)}
                          className={`w-full min-h-[54px] px-5 py-3 text-left text-base leading-snug transition-[color,background-color,opacity] duration-300 ${
                            chosen
                              ? 'bg-paper text-black'
                              : `bg-[#1c1b18] text-paper/90 hover:bg-[#2f2d29] hover:text-paper ${i === now && picked ? 'opacity-40' : ''}`
                          }`}
                        >
                          {t(`quiz.questions.${question.id}.${a.id}`)}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
          {page && <p className="lg:hidden mt-6 text-sm text-paper/70 leading-relaxed">{intro}</p>}
        </div>
      </div>
    </div>
  )
}
