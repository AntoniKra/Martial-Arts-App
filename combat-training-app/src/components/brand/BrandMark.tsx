import { useId } from 'react'

interface BrandMarkProps {
  className?: string
}

// The approved "CT" mark (M2 premium, owner's decision of 2026-12-09). It is decorative:
// the app name always stands next to it as text. The C follows the text colour (currentColor),
// so it reads in both themes; the T keeps the crimson-to-ember gradient from the theme tokens.
export function BrandMark({ className = '' }: BrandMarkProps) {
  const gradientId = `brand-mark-t-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg viewBox="19 25 60 50" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--app-brand-mark-start)' }} />
          <stop offset="0.58" style={{ stopColor: 'var(--app-brand-mark-mid)' }} />
          <stop offset="1" style={{ stopColor: 'var(--app-brand-mark-end)' }} />
        </linearGradient>
      </defs>
      <path fill="currentColor" d="M28 25H47L43.5 35.5H29.5V64.5H48L44.5 75H28L19 66V34Z" />
      <path fill={`url(#${gradientId})`} d="M52 25H72L68.5 35.5V75H58V35.5H48.5Z" />
      <path style={{ fill: 'var(--app-brand-mark-end)' }} d="M72 25H79L75.5 35.5H68.5Z" />
    </svg>
  )
}
