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
}

export function ScreenHeader({ title, layout = 'compact', titleSize, subtitle, eyebrow, action, onBack, disabled = false,
  headingRef, headingId, headingLevel = 1 }: ScreenHeaderProps) {
  const Heading = `h${headingLevel}` as const

  return <header className={`screen-header screen-header-${layout}${onBack ? ' has-back' : ''}${titleSize === 'large' ? ' has-large-title' : ''}`}>
    {onBack && <BackButton onClick={onBack} disabled={disabled} className="screen-header-back" />}
    <div className="screen-header-copy">
      {eyebrow && <div className="screen-header-eyebrow">{eyebrow}</div>}
      <Heading ref={headingRef} id={headingId} tabIndex={headingRef ? -1 : undefined} className="screen-header-title">{title}</Heading>
      {subtitle && <div className="screen-header-subtitle">{subtitle}</div>}
    </div>
    <div className="screen-header-action" aria-hidden={action ? undefined : true}>{action}</div>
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
