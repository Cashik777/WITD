import type { ReactNode } from 'react'
import { useFractal } from '@/hooks/useFractal'
import { photoCut } from '@/lib/photoCut'
import type { Product } from '@/types/product'

// The box a garment photo stands in, with the piece's own drawing behind it.
// `photo` is the base path of the photo inside; see lib/photoCut.ts.
export function Backdrop({
  art,
  photo,
  className,
  children,
}: {
  art: Pick<Product, 'slug' | 'tags'>
  photo: string | null | undefined
  className: string
  children: ReactNode
}) {
  const ref = useFractal<HTMLSpanElement>(art)
  return (
    <span ref={ref} className={`block ${photoCut(photo).tile} ${className}`}>
      {children}
    </span>
  )
}
