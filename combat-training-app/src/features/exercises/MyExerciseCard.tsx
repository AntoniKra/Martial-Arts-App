import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { DisciplineBadge } from '@/components/domain/DisciplineBadge'
import type { PersonalExercise } from '@/domain/exercise/exercise'
import { MIN_EXERCISE_RATINGS_FOR_AVERAGE, type ExerciseRatingSummary } from '@/domain/exercise/exerciseRatingSummary'
import { exerciseLabels as labels } from './exerciseLabels'
import { formatMyExerciseParameters } from './myExerciseList'

interface ExerciseAction {
  label: string
  run: () => void
  disabled?: boolean
  danger?: boolean
}

const averageFormat = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const ratingBarHeights = ['h-1', 'h-1.5', 'h-2', 'h-2.5', 'h-3'] as const

function ExerciseRatingLine({ average, count, latestRating }: ExerciseRatingSummary) {
  if (average === null) return <p className="text-xs text-muted tabular-nums">
    {labels.insufficientRatings(count, MIN_EXERCISE_RATINGS_FOR_AVERAGE)}
  </p>

  const filledBars = Math.round(average)
  return <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted tabular-nums">
    <span className="inline-flex items-baseline gap-2">
      <span aria-hidden="true" className="inline-flex items-end gap-0.5">
        {ratingBarHeights.map((height, index) => <span key={height}
          className={`w-1 ${height} ${index < filledBars ? 'bg-crimson' : 'bg-bd'}`} />)}
      </span>
      <strong className="font-display text-sm text-ink">{averageFormat.format(average)}</strong>
    </span>
    <span>{labels.ratingSummary(count, latestRating)}</span>
  </p>
}

export function MyExerciseCard({ exercise, actions, disabled, pending, referenced, ratingSummary }: {
  exercise: PersonalExercise; actions: readonly ExerciseAction[]; disabled: boolean; pending: boolean; referenced: boolean
  ratingSummary?: ExerciseRatingSummary
}) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !controls.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [open])

  function closeMenu() {
    trigger.current?.focus()
    setOpen(false)
  }

  function handleMenuKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) return
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
      }
      closeMenu()
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
    if (items.length === 0) return
    const index = items.findIndex((item) => item === document.activeElement)
    if (event.key === 'Home') items[0]?.focus()
    else if (event.key === 'End') items.at(-1)?.focus()
    else if (event.key === 'ArrowDown') items[(index + 1) % items.length]?.focus()
    else items[(index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length)]?.focus()
  }

  return <li className="my-exercise-card relative space-y-2 rounded-sm border border-bd bg-surface px-3 pt-2 pb-3"
    data-discipline={exercise.disciplines[0]} data-menu-open={open || undefined}>
    <div className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 pt-1">
        {exercise.disciplines.map((discipline) => <DisciplineBadge key={discipline} disciplineKey={discipline}
          className="my-exercise-discipline-badge" />)}
        <span className="border border-bd bg-elevated px-1.5 py-0.5 text-[11px] font-semibold text-muted">{labels.types[exercise.type]}</span>
      </div>
      <div ref={controls} className="relative -me-1 -mb-2 shrink-0" onKeyDown={handleMenuKeys}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
        <button type="button" ref={trigger} disabled={disabled} aria-label={labels.actions(exercise.namePl)}
          aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
          className="my-exercise-icon-button" onClick={() => setOpen(!open)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
          </svg>
        </button>
        {open && <div id={menuId} ref={menu} role="menu" aria-label={labels.actions(exercise.namePl)} className="my-exercise-menu">
          {actions.map(({ label, run, disabled: blocked, danger }) => <button key={label} type="button" role="menuitem" tabIndex={-1}
            className={danger ? 'text-crimson-ink' : undefined} disabled={disabled || blocked}
            onClick={() => { closeMenu(); run() }}>{label}</button>)}
        </div>}
      </div>
    </div>
    <h2 className="font-display text-[15px] leading-tight font-bold wrap-anywhere">{exercise.namePl}</h2>
    <div className="my-exercise-footer flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pt-2 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5 font-display font-bold text-ink">
        <svg aria-hidden="true" className="text-crimson-ink" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" />
        </svg>
        {exercise.defaultConfiguration.mode === 'rounds' ? labels.rounds : labels.continuous}
      </span>
      <span className="tabular-nums">{formatMyExerciseParameters(exercise.defaultConfiguration)}</span>
    </div>
    {ratingSummary && <ExerciseRatingLine {...ratingSummary} />}
    {pending && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
    {referenced && <p className="text-sm text-muted">{labels.referenced}</p>}
  </li>
}
