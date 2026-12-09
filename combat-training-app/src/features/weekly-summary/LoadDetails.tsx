import { CollapsibleCard } from '@/components/ui/CollapsibleCard'
import type { WeeklySessionLoad } from '@/domain/weekly-summary/weeklySummary'
import type { WorkoutSession } from '@/domain/workout-session/workoutSession.types'
import { categoryLabel } from '@/features/week-plan/weekPlanLabels'
import { formatActiveDurationSecondsPl, formatWorkoutSessionDatePl } from '@/features/workouts/utils/formatWorkoutSessionLabels'
import { workoutSessionName } from '@/features/workouts/utils/workoutSessionPresentation'
import { isRpeFromMemory } from '@/domain/workout-session/rpeRecall'
import { RpeRecallBadge } from '@/features/workout-feedback/RpeRecallBadge'
import { formatTrainingLoadPl, weeklySummaryLabels as labels } from './weeklySummaryLabels'

function sessionLabel(session: WorkoutSession): string {
  return session.source === 'quickTimer' ? `${workoutSessionName(session)} · ${categoryLabel(session.category)}` : workoutSessionName(session)
}

/** `workoutDate` is a calendar day; local noon keeps it on the same day in every timezone. */
function workoutDateLabel(workoutDate: string): string {
  return formatWorkoutSessionDatePl(`${workoutDate}T12:00:00`)
}

export function LoadDetails({ sessionLoads }: { sessionLoads: readonly WeeklySessionLoad[] }) {
  return <CollapsibleCard title={<>{labels.loadDetails}</>} description={labels.entryCount(sessionLoads.length)}>
    <ul aria-label={labels.loadDetails} className="space-y-3">
      {sessionLoads.map(({ session, load }) => <li key={session.id} className="space-y-2 border border-bd p-3">
        <div>
          <p className="break-words font-semibold">{sessionLabel(session)}</p>
          <p className="text-xs text-muted">{workoutDateLabel(session.workoutDate)}</p>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <div className="min-w-0"><dt className="text-xs text-muted">{labels.duration}</dt><dd className="tabular-nums">{formatActiveDurationSecondsPl(session.durationSeconds)}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted">{labels.sessionRpe}</dt><dd className="tabular-nums">{session.rpe ?? labels.noRpe}{isRpeFromMemory(session) && <><br /><RpeRecallBadge /></>}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted">{labels.sessionLoad}</dt><dd className="tabular-nums">{load === null ? labels.noLoad : formatTrainingLoadPl(load)}</dd></div>
        </dl>
      </li>)}
    </ul>
  </CollapsibleCard>
}
