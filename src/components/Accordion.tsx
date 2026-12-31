import { useId, useState, type ReactNode } from 'react'
import { PlusIcon, MinusIcon } from './icons'

export function Accordion({
  title,
  children,
  defaultOpen = false,
  plain = false,
  level: Heading = 'h3',
}: {
  title: string
  children: ReactNode
  defaultOpen?: boolean
  // Sentence-case title, for questions rather than labels.
  plain?: boolean
  // Whichever keeps the page's heading order unbroken.
  level?: 'h2' | 'h3'
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <div className="border-b border-line">
      <Heading>
        <button
          type="button"
          className="w-full py-4 flex items-center justify-between gap-4 text-left"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={id}
        >
          <span className={plain ? 'text-base text-paper' : 'text-xs tracking-widest uppercase text-paper'}>{title}</span>
          <span className="text-paper/70 shrink-0">{open ? <MinusIcon /> : <PlusIcon />}</span>
        </button>
      </Heading>
      <div id={id} hidden={!open} className="pb-5 text-base text-paper/80 leading-relaxed">
        {children}
      </div>
    </div>
  )
}
