type IconProps = { className?: string }

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function SearchIcon({ className = 'size-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

/** Flèche « suivant » — inversée automatiquement en RTL. */
export function ArrowIcon({ className = 'size-4' }: IconProps) {
  return (
    <svg {...base} className={`${className} rtl:-scale-x-100`}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export function MenuIcon({ className = 'size-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

/** Livre fermé à signet — le Coran, distinct du livre ouvert de la mémorisation. */
export function QuranIcon({ className = 'size-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15.5H6.5A1.5 1.5 0 0 0 5 20Z" />
      <path d="M5 20a1.5 1.5 0 0 0 1.5 1.5H19v-3" />
      <path d="M9 3v5l1.75-1.3L12.5 8V3" />
    </svg>
  )
}

/** Livre ouvert — mémorisation et lecture du Coran. */
export function BookIcon({ className = 'size-5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 6.5c-1.8-1.6-4.3-2-8-1.5v13c3.7-.5 6.2-.1 8 1.5 1.8-1.6 4.3-2 8-1.5V5c-3.7-.5-6.2-.1-8 1.5Z" />
      <path d="M12 6.5v13" />
    </svg>
  )
}
