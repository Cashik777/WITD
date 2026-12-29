import { useEffect, useRef } from 'react'
import { fractalSeed, productFractal } from '@/lib/fractal'
import type { Product } from '@/types/product'

const whenIdle = (run: () => void) =>
  'requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 1200 }) : setTimeout(run, 200)

// Draws the piece's fractal into the element the returned ref is put on. The
// garment comes first: the lines wait until it is near the screen and the
// browser has a free moment, then fade in ([data-art] in index.css). A catalog
// page would otherwise spend its busiest second drawing backgrounds.
export function useFractal<T extends HTMLElement>(product: Pick<Product, 'slug' | 'tags'>) {
  const ref = useRef<T>(null)
  const latest = useRef(product)
  latest.current = product
  const seed = fractalSeed(product)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let gone = false
    const draw = () => {
      if (gone) return
      for (const [name, value] of Object.entries(productFractal(latest.current))) el.style.setProperty(name, value)
      // A beat for the browser to load the drawing, or the fade would start
      // without it and the lines would jump in halfway.
      setTimeout(() => {
        if (!gone) el.dataset.art = ''
      }, 150)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        observer.disconnect()
        whenIdle(draw)
      },
      { rootMargin: '300px' }
    )
    observer.observe(el)
    return () => {
      gone = true
      observer.disconnect()
    }
  }, [seed])

  return ref
}
