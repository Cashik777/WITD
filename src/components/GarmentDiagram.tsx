import type { ReactNode } from 'react'
import type { Garment, GarmentKey } from '@/lib/sizeCharts'

// Where each measurement in the size guide is taken. The letters match the
// column headings. Outlines only, drawn by hand; nothing here is to scale.
const OUTLINE: Record<'tee' | 'hoodie' | 'pants', ReactNode> = {
  tee: <path d="M74 26c8 12 44 12 52 0l34 14 28 44-26 15-12-16v99H50V83L38 99 12 84l28-44z" />,
  hoodie: (
    <>
      <path d="M72 46C62 8 138 8 128 46l24 10 34 94-22 9-18-52v77H54v-77l-18 52-22-9 34-94z" />
      <path d="M72 46c8 14 48 14 56 0" />
      <path d="M72 184v-34l12-14h32l12 14v34" opacity=".5" />
    </>
  ),
  pants: (
    <>
      <path d="M62 16h76l12 168h-38l-12-96-12 96H50z" />
      <path d="M61 30h78" opacity=".5" />
    </>
  ),
}

const LINES: Record<Exclude<Garment, 'hat'>, Partial<Record<GarmentKey, { d: string; at: [number, number] }>>> = {
  tee: {
    width: { d: 'M52 92h96', at: [112, 86] },
    length: { d: 'M74 28v152', at: [82, 148] },
    sleeveShoulder: { d: 'M160 42l27 42', at: [182, 56] },
  },
  hoodie: {
    width: { d: 'M56 112h88', at: [112, 106] },
    length: { d: 'M74 48v134', at: [82, 134] },
    sleeveShoulder: { d: 'M152 58l33 91', at: [176, 88] },
    sleeveNeck: { d: 'M100 56l52 2 33 91', at: [176, 88] },
  },
  pants: {
    waistFlat: { d: 'M62 23h76', at: [146, 27] },
    inseam: { d: 'M100 90l12 92', at: [116, 134] },
  },
}

export function GarmentDiagram({ type, letters, label }: { type: Garment; letters: Partial<Record<GarmentKey, string>>; label: string }) {
  if (type === 'hat') return null
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={label} className="w-36 sm:w-44 shrink-0 text-paper">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" className="text-mist">
        {OUTLINE[type]}
      </g>
      {(Object.keys(letters) as GarmentKey[]).map((key) => {
        const line = LINES[type][key]
        return (
          line && (
            <g key={key}>
              <path d={line.d} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="5 4" />
              <text x={line.at[0]} y={line.at[1]} fill="currentColor" fontSize="15" fontWeight="600">
                {letters[key]}
              </text>
            </g>
          )
        )
      })}
    </svg>
  )
}
