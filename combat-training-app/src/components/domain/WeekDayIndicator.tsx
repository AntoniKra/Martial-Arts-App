import type { WeekDayState } from './weekDayPresentation'
import { useMotionChange } from '@/components/useMotionChange'
import { weekDayLabels } from './weekDayLabels'

export function WeekDayIndicator({ name, short, state, today = false, variant = 'progress' }: { name: string; short: string; state: WeekDayState; today?: boolean; variant?: 'progress' | 'home' }) {
  const changed = useMotionChange(state)
  return <div className={`${variant === 'home' ? 'home-week-day' : 'progress-week-day'} flex flex-col items-center gap-[7px] text-[11px] font-bold tracking-[0.04em] ${today ? 'text-ink' : 'text-muted'}`}>
    <span>{short}</span>
    <span key={state} role="img" aria-label={weekDayLabels.status(name.toLocaleLowerCase('pl-PL'), weekDayLabels.states[state], today)} className={`week-day-dot is-${state} ${changed && variant !== 'home' ? 'motion-status-change' : ''}`}>
      {state === 'done' && <span aria-hidden="true">✓</span>}
      {state === 'missed' && <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M7 12h10" /></svg>}
      {/* „?” tells an unavailable plan apart from a free day without relying on colour (accessibility audit D2, 16.12.2026). */}
      {state === 'unavailable' && <span aria-hidden="true" className="font-display text-[13px] font-extrabold text-muted">?</span>}
    </span>
    <span aria-hidden="true" className={`h-0.5 w-4 ${today ? 'bg-crimson-ink' : ''}`} />
  </div>
}
