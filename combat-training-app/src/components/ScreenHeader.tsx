import type { ReactNode, Ref } from 'react'
import { useNavigate } from 'react-router-dom'
import { screenBackTarget } from './screenBackTarget'
import { BackButton } from './ui/BackButton'

interface ScreenHeaderProps {
  title: string
  layout?: 'expanded' | 'compact'
  titleSize?: 'large'
  subtitle?: ReactNode
  eyebrow?: ReactNode
  action?: ReactNode
  onBack?: () => void
  disabled?: boolean
  headingRef?: Ref<HTMLHeadingElement>
  headingId?: string
  headingLevel?: 1 | 2 | 4
  // Keep existing callers working while moving them to the two layouts.
  variant?: 'main' | 'home' | 'subscreen' | 'form' | 'summary' | 'centered'
}

export function ScreenHeader({ title, layout, titleSize, subtitle, eyebrow, action, onBack, disabled = false,
  headingRef, headingId, headingLevel = 1, variant }: ScreenHeaderProps) {
  const Heading = `h${headingLevel}` as const
  const expanded = layout ? layout === 'expanded' : variant === 'main' || variant === 'home' || variant === 'summary'
  const large = titleSize === 'large' || variant === 'main' || variant === 'home'

  return <header className={`screen-header ${expanded ? 'screen-header-expanded' : 'screen-header-compact'}${onBack ? ' has-back' : ''}${large ? ' has-large-title' : ''}`}>
    {onBack && <BackButton onClick={onBack} disabled={disabled} className="screen-header-back" />}
    <div className="screen-header-copy">
      {eyebrow && <div className="screen-header-eyebrow">{eyebrow}</div>}
      <Heading ref={headingRef} id={headingId} tabIndex={headingRef ? -1 : undefined} className="screen-header-title">{title}</Heading>
      {subtitle && <div className="screen-header-subtitle">{subtitle}</div>}
    </div>
    {action && <div className="screen-header-action">{action}</div>}
  </header>
}

export function RouteScreenHeader({ fallback, ...props }: Omit<ScreenHeaderProps, 'onBack'> & { fallback: string }) {
  const navigate = useNavigate()
  return <ScreenHeader {...props} onBack={() => {
    const target = screenBackTarget(window.history.state, fallback)
    if (typeof target === 'number') void navigate(target)
    else void navigate(target)
  }} />
}

export function LiveScreenHeader({ exit, title, progress, action }: {
  exit: ReactNode
  title: string
  progress: ReactNode
  action: ReactNode
}) {
  return <header className="player-topbar">
    {exit}
    <div className="min-w-0 text-center">
      <p className="topbar-plan-title">{title}</p>
      <p className="player-step-progress">{progress}</p>
    </div>
    {action}
  </header>
}
