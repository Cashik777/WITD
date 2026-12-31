import { LL } from './LL'
import { QuizMark } from './QuizMark'
import { useLocale } from '@/hooks/useLocale'
import { QUIZ } from '@/lib/quiz'

// The way into the quiz from the middle of the shop, where the choice of
// sixty pieces starts to feel like too much.
export function QuizStrip() {
  const { t } = useLocale()
  return (
    <section className="col-span-full bg-ink px-6 py-8 md:px-10 md:py-9 flex flex-col md:flex-row md:items-center gap-6 md:gap-10">
      <QuizMark drawn={3} className="w-28 md:w-36 shrink-0" />
      <div className="flex-1">
        <h2 className="font-display text-2xl md:text-3xl text-paper text-balance">{t('quiz.stripTitle')}</h2>
        <p className="mt-2 text-base text-paper/75 max-w-md leading-relaxed">{t('quiz.stripBody', { count: QUIZ.length })}</p>
      </div>
      <LL to="/discover" className="shrink-0 h-[52px] px-8 inline-flex items-center justify-center bg-paper text-black text-xs tracking-widest uppercase hover:bg-white">
        {t('quiz.start')}
      </LL>
    </section>
  )
}
