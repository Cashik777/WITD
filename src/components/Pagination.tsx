import { useLocale } from '@/hooks/useLocale'

interface PaginationProps {
  page: number
  totalPages: number
  onChange: (page: number) => void
}

// Numbered pager, shown under the product grid once a category/filter view
// has more than one page's worth of products (see Shop.tsx's PAGE_SIZE).
// Keeps the full page-number row rather than collapsing with ellipses —
// the catalog is small enough that this never needs to handle double-digit
// page counts.
export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  const { t } = useLocale()
  if (totalPages <= 1) return null

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1)

  return (
    <nav className="mt-16 flex items-center justify-center gap-2" aria-label={t('shop.pagination')}>
      <button
        onClick={() => onChange(page - 1)}
        disabled={page === 1}
        className="px-3 h-11 md:h-9 text-xs tracking-widest uppercase border border-line text-paper/70 hover:border-mist disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:border-line"
      >
        {t('shop.prevPage')}
      </button>
      {pages.map((p) => (
        <button
          key={p}
          onClick={() => onChange(p)}
          aria-current={p === page ? 'page' : undefined}
          className={`w-11 h-11 md:w-9 md:h-9 text-xs border transition-colors ${
            p === page ? 'bg-paper text-black border-paper' : 'border-line text-paper/70 hover:border-mist'
          }`}
        >
          {p}
        </button>
      ))}
      <button
        onClick={() => onChange(page + 1)}
        disabled={page === totalPages}
        className="px-3 h-11 md:h-9 text-xs tracking-widest uppercase border border-line text-paper/70 hover:border-mist disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:border-line"
      >
        {t('shop.nextPage')}
      </button>
    </nav>
  )
}
