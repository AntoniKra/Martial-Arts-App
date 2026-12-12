import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { calculateWeeklySummary, type RecordedTime, type WeeklySummary as WeeklySummaryData } from '@/domain/weekly-summary/weeklySummary'
import { calculateWeeklySeries } from '@/domain/weekly-summary/weeklySeries'
import { calculateTypicalWeek } from '@/domain/weekly-summary/typicalWeek'
import { compareWeeklyLoad, compareWeeklyWellbeing } from '@/domain/weekly-summary/weeklyNorm'
import { hasWellbeingConsent } from '@/domain/wellbeing/wellbeingConsent'
import { profileDataUnavailable } from '@/features/profile/profileDataUnavailable'
import { formatSparringRounds, sparringSummaryLabels } from '@/features/workouts/sparringSummaryLabels'
import { formatActiveDurationSecondsPl } from '@/features/workouts/utils/formatWorkoutSessionLabels'
import { LoadDetails } from './LoadDetails'
import { WeeklyChart } from './WeeklyChart'
import { TypicalWeekComparison } from './TypicalWeekComparison'
import { WeeklyNorm } from './WeeklyNorm'
import { formatWeeklyLoadPl, weeklySummaryLabels as labels } from './weeklySummaryLabels'

function RecordedTimeRow({ time, total, label, recordedLabel }: {
  time: RecordedTime; total: number; label: string; recordedLabel: string
}) {
  const incomplete = time.knownCount < total
  return <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
    <dt className="text-sm text-muted">{incomplete ? recordedLabel : label}</dt>
    <dd className="tabular-nums">{total === 0 ? formatActiveDurationSecondsPl(0) : time.seconds === null ? labels.noData : formatActiveDurationSecondsPl(time.seconds)}</dd>
    {incomplete && <dd className="col-span-2 text-xs text-muted">{labels.coverage(time.knownCount, total)}</dd>}
  </div>
}

function LoadRows({ summary }: { summary: WeeklySummaryData }) {
  const { load, workoutCount } = summary
  const incomplete = load.knownCount < workoutCount
  return <>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
      <dt className="text-sm text-muted">{incomplete ? labels.recordedLoad : labels.load}</dt>
      <dd className="tabular-nums">{formatWeeklyLoadPl(summary)}</dd>
      <dd className="col-span-2 text-xs text-muted">{labels.loadHint}</dd>
      {workoutCount > 0 && <dd className="col-span-2 text-sm">{labels.rpe(load.knownCount, workoutCount)}</dd>}
      {incomplete && load.knownCount > 0 && <dd className="col-span-2 text-xs text-muted">{labels.loadPartial}</dd>}
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
      <dt className="text-sm text-muted">{labels.loadDuration}</dt>
      <dd className="tabular-nums">{workoutCount === 0 ? formatActiveDurationSecondsPl(0) : load.durationSeconds === null ? labels.noData : formatActiveDurationSecondsPl(load.durationSeconds)}</dd>
    </div>
  </>
}

export function WeeklySummary({ weekStart, showTrends = true }: { weekStart: string; showTrends?: boolean }) {
  const { sessions, retrySessions, currentWeek, profile, wellbeing } = useWorkoutData()
  const unavailable = sessions.status === 'loading' ? 'loading'
    : sessions.status === 'error' ? 'error'
      : !sessions.complete || sessions.invalidDocumentIds.length > 0 ? 'incomplete' : null
  const summary = unavailable ? null : calculateWeeklySummary(weekStart, sessions.items)
  const typical = summary ? calculateTypicalWeek(weekStart, sessions.items) : null
  const rounds = summary?.sparringIntensity
  const weeks = summary && showTrends ? calculateWeeklySeries(weekStart, sessions.items, currentWeek) : null
  const consented = profile.status === 'ready' && hasWellbeingConsent(profile.items[0])
  const wellbeingComparison = summary && consented && !profileDataUnavailable(wellbeing)
    ? compareWeeklyWellbeing(weekStart, consented, wellbeing.items) : null
  return <section aria-label={labels.title} className="space-y-4 border border-bd bg-surface p-4">
    <h2 className="font-display text-xl font-semibold">{labels.title}</h2>
    {unavailable ? <div role={unavailable === 'error' ? 'alert' : 'status'} className="space-y-3">
      <p className="text-sm text-muted">{labels[unavailable]}</p>
      {unavailable !== 'loading' && <button type="button" className={getButtonClassName({ variant: 'secondary' })} onClick={retrySessions}>{labels.retry}</button>}
    </div> : summary && rounds && <>
      {summary.workoutCount === 0 && <p className="text-sm text-muted">{labels.empty}</p>}
      <p className="font-display text-lg font-semibold">{labels.workouts}: {summary.workoutCount}</p>
      <p className="text-sm text-muted">{labels.completed}: {summary.completedCount} · {labels.partial}: {summary.partialCount}</p>
      <dl className="space-y-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
          <dt className="text-sm text-muted">{labels.duration}</dt><dd className="tabular-nums">{formatActiveDurationSecondsPl(summary.durationSeconds)}</dd>
          <dd className="col-span-2 text-xs text-muted">{labels.durationHint}</dd>
        </div>
        <RecordedTimeRow time={summary.work} total={summary.workoutCount} label={labels.work} recordedLabel={labels.recordedWork} />
        <RecordedTimeRow time={summary.sparring} total={summary.workoutCount} label={labels.sparring} recordedLabel={labels.recordedSparring} />
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
          <dt className="text-sm text-muted">{sparringSummaryLabels.rounds}</dt>
          <dd className="max-w-48 text-right text-sm tabular-nums">{formatSparringRounds(rounds).inline}</dd>
          {rounds.intensityKnownCount < rounds.workoutCount && <dd className="col-span-2 text-xs text-muted">
            {sparringSummaryLabels.intensityCoverage(rounds.intensityKnownCount, rounds.workoutCount)}
          </dd>}
          {rounds.roundsUnknownCount > 0 && <dd className="col-span-2 text-xs text-muted">
            {sparringSummaryLabels.unknownRounds(rounds.roundsUnknownCount)}
          </dd>}
          {rounds.hardRoundsUnknownCount > 0 && <dd className="col-span-2 text-xs text-muted">
            {sparringSummaryLabels.hardRoundsUnknown(rounds.hardRoundsUnknownCount)}
          </dd>}
        </div>
        <LoadRows summary={summary} />
      </dl>
      <WeeklyNorm load={compareWeeklyLoad(summary, typical)} consented={consented} wellbeing={wellbeingComparison} />
      {showTrends && <TypicalWeekComparison typical={typical} summary={summary} isCurrent={weekStart === currentWeek} />}
      {summary.sessionLoads.length > 0 && <LoadDetails sessionLoads={summary.sessionLoads} />}
      {sessions.hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
      {weeks && <WeeklyChart weeks={weeks} />}
    </>}
  </section>
}
