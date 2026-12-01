// Native `scrollIntoView({ behavior: 'smooth' })` uses the browser's own
// (usually fairly linear/abrupt) easing with no control over duration — it
// reads as a mechanical snap rather than the gentle ease-out feel used for
// every other motion on the site (see tailwind.config.js's `ease-witd`,
// cubic-bezier(0.22, 1, 0.36, 1)). This re-implements that exact curve in
// JS (the standard Newton-Raphson/bisection solver browsers use internally
// for CSS cubic-bezier()) so a horizontal scroll can share the same feel.
function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number) {
  const a = (a1: number, a2: number) => 1 - 3 * a2 + 3 * a1
  const b = (a1: number, a2: number) => 3 * a2 - 6 * a1
  const c = (a1: number) => 3 * a1

  const calc = (t: number, a1: number, a2: number) => ((a(a1, a2) * t + b(a1, a2)) * t + c(a1)) * t
  const slope = (t: number, a1: number, a2: number) => 3 * a(a1, a2) * t * t + 2 * b(a1, a2) * t + c(a1)

  const getTForX = (x: number) => {
    let t = x
    for (let i = 0; i < 4; i++) {
      const currentSlope = slope(t, p1x, p2x)
      if (currentSlope === 0) break
      t -= (calc(t, p1x, p2x) - x) / currentSlope
    }
    return t
  }

  return (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : calc(getTForX(x), p1y, p2y))
}

const easeWitd = cubicBezier(0.22, 1, 0.36, 1)

export function smoothScrollTo(el: HTMLElement, targetLeft: number, duration = 500): void {
  const startLeft = el.scrollLeft
  const change = targetLeft - startLeft
  if (change === 0) return
  const startTime = performance.now()

  function step(now: number) {
    const progress = Math.min((now - startTime) / duration, 1)
    el.scrollLeft = startLeft + change * easeWitd(progress)
    if (progress < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
