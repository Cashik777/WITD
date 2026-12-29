import { useEffect, useState } from 'react'
import { ShopDropButton, LOOK_UP_SWEEP } from './ShopDropButton'

// Mobile visitors tend to scroll straight past the Hero's "Shop the Drop"
// button without clicking it, and nothing else on the homepage keeps a shop
// entry point within reach after that. Same visibility approach as
// StickyMobileBuyBar: a direct getBoundingClientRect() check on scroll, not
// an IntersectionObserver — an observer's callback can lag behind a fast
// mobile swipe and the bar fails to appear until the next scroll settles.
export function StickyMobileShopBar() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const checkPosition = () => {
      const el = document.getElementById('hero-section')
      if (!el) return
      const { bottom } = el.getBoundingClientRect()
      const footer = document.getElementById('site-footer')
      const footerVisible = footer ? footer.getBoundingClientRect().top < window.innerHeight : false
      // It would lie on top of the quiz's answers.
      const quiz = document.getElementById('quiz')?.getBoundingClientRect()
      const quizVisible = !!quiz && quiz.top < window.innerHeight * 0.75 && quiz.bottom > window.innerHeight * 0.4
      setVisible(bottom < 0 && !footerVisible && !quizVisible)
    }

    checkPosition()
    window.addEventListener('scroll', checkPosition, { passive: true })
    window.addEventListener('resize', checkPosition)
    return () => {
      window.removeEventListener('scroll', checkPosition)
      window.removeEventListener('resize', checkPosition)
    }
  }, [])

  if (!visible) return null

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-black border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <ShopDropButton
        lookPath={LOOK_UP_SWEEP}
        className="w-full h-12 bg-paper text-black text-xs tracking-widest uppercase"
      />
    </div>
  )
}
