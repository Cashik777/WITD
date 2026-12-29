// Purely decorative. The storefront's content column is capped at
// max-w-content (1440px, see tailwind.config) for readability — on a wide
// monitor or TV that leaves flat black margins on either side. This fills
// those margins (and only those margins — it's pinned to sit just outside
// the content column, so it's clipped away entirely on narrower screens)
// with a faint echo of the WitdSymbol rings/arcs from Hero.tsx, so the page
// still reads as "designed" rather than empty once there's room to show it.
function Rings() {
  return (
    <svg viewBox="0 0 640 1000" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true">
      <circle cx="560" cy="420" r="300" fill="none" stroke="#26251F" strokeWidth="1.5" opacity="0.6" />
      <circle cx="560" cy="420" r="190" fill="none" stroke="#26251F" strokeWidth="1.5" opacity="0.45" />
      <path d="M 320 250 A 270 270 0 0 1 700 420" fill="none" stroke="#8FA98F" strokeWidth="2" opacity="0.22" />
      <path d="M 350 580 A 270 270 0 0 0 700 420" fill="none" stroke="#7E93B0" strokeWidth="2" opacity="0.2" />
    </svg>
  )
}

export function WideScreenAtmosphere() {
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div className="relative mx-auto h-full max-w-content">
        <div className="absolute right-full top-0 h-full w-[640px] atmosphere">
          <Rings />
        </div>
        <div className="absolute left-full top-0 h-full w-[640px] scale-x-[-1] atmosphere">
          <Rings />
        </div>
      </div>
    </div>
  )
}
