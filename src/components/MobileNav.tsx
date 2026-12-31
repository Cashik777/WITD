import { useNavigate } from 'react-router-dom'
import type { SyntheticEvent } from 'react'
import { WitdSymbol } from './WitdSymbol'
import { CloseIcon } from './icons'
import { LL } from './LL'
import { useLocale } from '@/hooks/useLocale'
import { useDialog } from '@/hooks/useDialog'

interface MobileNavProps {
  open: boolean
  onClose: () => void
  links: { label: string; full?: string; to: string }[]
  // Shown smaller, under the main ones.
  moreLinks: { label: string; to: string }[]
}

export function MobileNav({ open, onClose, links, moreLinks }: MobileNavProps) {
  const navigate = useNavigate()
  const { t, path } = useLocale()
  const panel = useDialog<HTMLDivElement>(open, onClose)

  // A plain <Link onClick> relies on the browser synthesizing a click after
  // the tap — which, on this panel specifically, real phones (and a
  // dispatched TouchEvent in testing) don't reliably do, leaving the link
  // completely dead on touch despite working fine with a mouse. Navigating
  // explicitly on touchend — and preventDefault to stop a duplicate
  // synthesized click from firing — makes it work regardless of whether
  // that synthesis happens.
  const go = (to: string) => (e: SyntheticEvent) => {
    e.preventDefault()
    onClose()
    navigate(path(to))
  }

  return (
    <div
      className={`fixed inset-0 z-[60] lg:hidden ${open ? '' : 'pointer-events-none'}`}
    >
      <div
        className={`absolute inset-0 bg-black/70 transition-opacity duration-300 ease-witd ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('nav.menu')}
        className={`absolute inset-y-0 left-0 w-[84%] max-w-sm bg-black border-r border-line flex flex-col transition-transform duration-300 ease-witd ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-line">
          <LL to="/" onClick={go('/')} onTouchEnd={go('/')} className="flex items-center gap-2.5">
            <WitdSymbol className="w-9 h-9 text-paper" />
            <span className="font-display text-2xl text-paper">WITD</span>
          </LL>
          <button aria-label={t('nav.closeMenu')} onClick={onClose} className="p-3 -mr-3 text-paper">
            <CloseIcon />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overscroll-contain flex flex-col px-5 py-4">
          {links.map((link) => (
            <LL
              key={link.label}
              to={link.to}
              onClick={go(link.to)}
              onTouchEnd={go(link.to)}
              className="py-3.5 font-display text-2xl text-paper border-b border-line/60"
            >
              {link.full ?? link.label}
            </LL>
          ))}
          <div className="mt-4 grid grid-cols-2 gap-x-4">
            {moreLinks.map((link) => (
              <LL key={link.label} to={link.to} onClick={go(link.to)} onTouchEnd={go(link.to)} className="py-3 text-sm text-paper/80">
                {link.label}
              </LL>
            ))}
          </div>
        </nav>

        <div className="shrink-0 px-5 py-5 text-xs text-mist tracking-wide">
          {t('mobileNav.tagline')}
        </div>
      </div>
    </div>
  )
}
