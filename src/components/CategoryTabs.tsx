import { useEffect, useRef, useState } from 'react'
import { smoothScrollTo } from '@/lib/smoothScrollTo'

interface CategoryTabsProps {
  categories: { key: string; label: string; active: boolean }[]
  onSelect: (key: string) => void
}

// The horizontal category strip (All/T-Shirts/Hoodies/...) reads as "just
// a row of buttons, nothing more" on a phone — no scrollbar worth noticing,
// no arrows, and tapping a tab near the cut-off edge didn't bring it fully
// into view (reported directly: unclear it's draggable, and tapping Hoodies
// "didn't move the strip"). Two fixes: a soft edge fade that only shows
// while there's more to scroll in that direction (the same "there's more
// here" cue infinite-scroll feeds use), and scrolling the tapped tab into
// view so the strip visibly reacts to every tap, not just a drag.
export function CategoryTabs({ categories, onSelect }: CategoryTabsProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const updateFades = () => {
      setCanScrollLeft(el.scrollLeft > 4)
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
    }
    updateFades()
    el.addEventListener('scroll', updateFades, { passive: true })
    window.addEventListener('resize', updateFades)
    return () => {
      el.removeEventListener('scroll', updateFades)
      window.removeEventListener('resize', updateFades)
    }
  }, [categories.length])

  // Picking a category now updates the URL (so a reload keeps it), and the
  // Shop page remounts on every URL change — which recreates this whole
  // strip from scratch, wiping out any scroll position an imperative
  // scrollIntoView() in a click handler had just started. Scrolling the
  // active tab into view here instead, on mount/whenever it changes, lands
  // correctly however the component got to this state: a fresh mount from
  // picking a tab, or a direct link straight into a category.
  //
  // Nudge toward whichever edge the tab is nearest, rather than forcing it
  // to the center — a small directional slide reads as "the strip followed
  // your tap", where re-centering every time reads as a bigger, less
  // predictable jump (and does nothing at all once the active tab is
  // already near the middle).
  const activeKey = categories.find((c) => c.active)?.key
  useEffect(() => {
    const container = scrollRef.current
    const tab = activeKey ? itemRefs.current[activeKey] : null
    if (!container || !tab) return
    const padding = 24
    const visibleLeft = container.scrollLeft
    const visibleRight = container.scrollLeft + container.clientWidth
    let target = container.scrollLeft
    if (tab.offsetLeft < visibleLeft + padding) {
      target = tab.offsetLeft - padding
    } else if (tab.offsetLeft + tab.offsetWidth > visibleRight - padding) {
      target = tab.offsetLeft + tab.offsetWidth - container.clientWidth + padding
    }
    const max = container.scrollWidth - container.clientWidth
    smoothScrollTo(container, Math.max(0, Math.min(target, max)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey])

  return (
    <div className="relative -mx-5 md:mx-0">
      <div
        ref={scrollRef}
        className="flex items-center gap-2 overflow-x-auto px-5 pb-2 md:px-0"
        style={{ scrollSnapType: 'x proximity' }}
      >
        {categories.map((cat) => (
          <button
            key={cat.key}
            ref={(el) => {
              itemRefs.current[cat.key] = el
            }}
            onClick={() => onSelect(cat.key)}
            style={{ scrollSnapAlign: 'start' }}
            className={`shrink-0 px-4 py-2 text-xs tracking-widest uppercase border transition-colors ${
              cat.active ? 'bg-paper text-black border-paper' : 'border-line text-paper/70 hover:border-mist'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>
      <div
        aria-hidden="true"
        className={`md:hidden pointer-events-none absolute right-0 top-0 bottom-2 w-6 bg-gradient-to-l from-black/60 to-transparent transition-opacity duration-200 ${
          canScrollRight ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`md:hidden pointer-events-none absolute left-0 top-0 bottom-2 w-6 bg-gradient-to-r from-black/60 to-transparent transition-opacity duration-200 ${
          canScrollLeft ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  )
}
