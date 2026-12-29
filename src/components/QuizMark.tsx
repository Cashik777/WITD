// The WITD mark, drawn one line per answered question: whoever finishes the
// quiz has completed it. The point in the middle is the observer, so it is
// there from the start. Which line comes when is up to `order`; the quiz deals
// a new one every time. Lines follow the middle of the shapes in WitdSymbol.
const LINES = [
  { d: 'M12 30H288', color: '#3f48cb' },
  { d: 'M12 30L101 118', color: '#ec1c24' },
  { d: 'M151 30V69', color: '#3f48cb' },
  { d: 'M101 118L151 69', color: '#ec1c24' },
  { d: 'M151 69L200 118', color: '#ec1c24' },
  { d: 'M200 118L288 30', color: '#ec1c24' },
  { d: 'M107 123H194L150 162Z', color: '#6bff00' },
]

const IN_ORDER = LINES.map((_, i) => i)

export function shuffledLines(): number[] {
  const order = [...IN_ORDER]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

export function QuizMark({ drawn, order = IN_ORDER, className = '' }: { drawn: number; order?: number[]; className?: string }) {
  const lit = new Set(order.slice(0, drawn))
  return (
    <svg viewBox="4 22 292 148" className={className} fill="none" strokeWidth="5" strokeLinejoin="round" aria-hidden="true">
      {LINES.map(({ d }) => (
        <path key={d} d={d} stroke="#4A473F" />
      ))}
      {LINES.map(({ d, color }, i) => (
        <path
          key={d}
          d={d}
          stroke={color}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={lit.has(i) ? 0 : 1}
          opacity={lit.has(i) ? 1 : 0}
          style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      ))}
      <circle cx="150.5" cy="103" r="4.5" className="fill-paper" />
    </svg>
  )
}
