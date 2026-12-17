import { useContext } from 'react'
import { WorkoutDataContext } from '@/application/workoutDataContext'
import { wellbeingWorkoutContext } from '@/domain/wellbeing/wellbeing'
import { hasWellbeingConsent } from '@/domain/wellbeing/wellbeingConsent'
import { wellbeingCategoryLabels, wellbeingLabels, wellbeingQuestions } from './wellbeingLabels'

/** Morning wellbeing on the workout date, as a labelled row (owner decision 34, 16.12.2026). „Dziś” is gone:
 * the row also appears on past workouts in the history. `metric` renders a `<dl>` row for the history card. */
export function WellbeingWorkoutLine({ date, variant }: { date: string; variant: 'form' | 'metric' }) {
  const data = useContext(WorkoutDataContext)
  if (!data || !hasWellbeingConsent(data.profile.items[0])) return null
  const state = data.wellbeing
  if (state.status !== 'ready' || !state.complete || state.invalidDocumentIds.length) return null
  const worse = wellbeingWorkoutContext(state.items, date)
  if (worse === null) return null
  const context = worse.length ? worse.map((field) => `${wellbeingQuestions[field].name.toLocaleLowerCase('pl')} ${wellbeingCategoryLabels.worse}`).join(', ') : wellbeingCategoryLabels.typical
  if (variant === 'metric') {
    return <div className="history-metric"><dt>{wellbeingLabels.morningLabel}</dt><dd>{context.charAt(0).toLocaleUpperCase('pl') + context.slice(1)}</dd></div>
  }
  return <p className="flex flex-wrap items-baseline gap-x-2 text-sm leading-relaxed">
    <span className="font-display text-[11px] font-extrabold tracking-[0.1em] text-muted uppercase">{wellbeingLabels.morningLabel}</span>
    <span className="font-semibold text-ink">{context}</span>
  </p>
}
