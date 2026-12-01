// Native `scrollIntoView({ behavior: 'smooth' })` uses the browser's own
// easing with no control over duration — reads as a mechanical snap. The
// site's own `ease-witd` (cubic-bezier(0.22, 1, 0.36, 1), tailwind.config.js)
// isn't a better fit here either: it's tuned for short UI micro-transitions
// and front-loads almost all of its motion into the first third of the
// duration, so over a visible scroll distance it reads as a quick snap
// followed by a long, confusing hang rather than a glide. A symmetric
// ease-in-out-cubic (gentle start, gentle finish, speed peaks in the
// middle) is what actually reads as smooth for this kind of motion. This
// re-implements that curve in JS (the standard Newton-Raphson/bisection
// solver browsers use internally for CSS cubic-bezier()).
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

const easeInOutCubic = cubicBezier(0.65, 0, 0.35, 1)

export function smoothScrollTo(el: HTMLElement, targetLeft: number, duration = 600): void {
  const startLeft = el.scrollLeft
  const change = targetLeft - startLeft
  if (change === 0) return
  const startTime = performance.now()

  function step(now: number) {
    const progress = Math.min((now - startTime) / duration, 1)
    el.scrollLeft = startLeft + change * easeInOutCubic(progress)
    if (progress < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
