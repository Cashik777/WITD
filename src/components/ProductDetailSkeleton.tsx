// Shown instead of `return null` while ProductDetail.tsx is still resolving
// the product (first load, or an unlisted product's direct-fetch fallback).
// Mirrors the real page's container padding, breadcrumb row, two-column
// grid and gallery aspect ratio so the layout doesn't jump once the real
// content swaps in — a blank page here measured as 0.86 CLS on a slow
// connection/CPU, since every element below it was shifting into existence
// at once. Never shorter than the screen, or the footer shows for a moment.
function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-sm bg-line ${className}`} />
}

export function ProductDetailSkeleton() {
  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-5 md:pt-6 pb-8 md:pb-12 min-h-screen">
      <nav className="mb-3 md:mb-4 h-10 flex items-center">
        <Bar className="h-4 w-40" />
      </nav>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 lg:gap-16">
        <div className="gallery-desk">
          <div className="gallery-main aspect-[4/5] bg-line animate-pulse rounded-sm" />
        </div>

        <div>
          <Bar className="h-8 w-3/4" />
          <Bar className="mt-3 h-5 w-24" />
          <div className="mt-5 space-y-2 max-w-md">
            <Bar className="h-3.5 w-full" />
            <Bar className="h-3.5 w-full" />
            <Bar className="h-3.5 w-2/3" />
          </div>

          <div className="mt-8 space-y-7">
            <div className="flex gap-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="w-9 h-9 shrink-0 rounded-full bg-line animate-pulse" />
              ))}
            </div>
            <div className="grid grid-cols-6 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Bar key={i} className="h-11" />
              ))}
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3">
            <Bar className="h-[52px] w-full" />
            <Bar className="h-[52px] w-full" />
          </div>
        </div>
      </div>
    </div>
  )
}
