import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { workoutDataLabels } from '@/application/workoutDataLabels'
import { RouteScreenHeader } from '@/components/ScreenHeader'
import { actionLabels } from '@/components/ui/actionLabels'
import { BackIcon } from '@/components/ui/BackButton'
import { DisciplineBadge } from '@/components/domain/DisciplineBadge'
import { PlayIcon } from '@/components/icons/PlayIcon'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import type { ExerciseRatingSummary } from '@/domain/exercise/exerciseRatingSummary'
import { calculateWorkoutPlanSummary } from '@/domain/workout/workoutCalculations'
import { blockCountNoun, exerciseCountNoun, roundCountNoun } from '@/domain/workout/workoutCountLabels'
import type { WorkoutPlan } from '@/domain/workout/workout.types'
import type { WorkoutPlanDetailsLoadState } from '@/features/workout-details/types/workoutPlanDetails.types'
import { formatEstimatedDuration } from '@/domain/time/formatDuration'
import { WorkoutPlanActions } from '@/features/workout-details/components/WorkoutPlanActions'
import { countFocusExercises } from '@/domain/focus-skill/focusSkillSelectors'
import { focusSkillLabels } from '@/features/focus-skills/focusSkillLabels'
import { workoutPlanLabels } from '@/features/workouts/workoutPlanLabels'
import { ReadOnlyWorkoutTimeline } from '@/features/workout-builder/components/ReadOnlyWorkoutTimeline'
import { workoutBuilderLabels } from '@/features/workout-builder/workoutBuilderLabels'

import './workoutPlanDetails.css'

interface WorkoutPlanDetailsViewProps {
  correctionNotes?: ReactNode
  ratings?: ReadonlyMap<string, ExerciseRatingSummary>
  loadState: WorkoutPlanDetailsLoadState
  hasPendingWrites: boolean
  workoutsListPath: string
  newWorkoutPath: string
  workoutActivePath: string
  workoutEditPath: string
  onDelete: () => Promise<void>
  onRetry: () => void
}

function StatusPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center border border-bd bg-surface px-6 py-12 text-center">
      {children}
    </div>
  )
}

function WorkoutPlanDetailsLoadingState({ workoutsListPath }: { workoutsListPath: string }) {
  return (
    <StatusPanel>
      <RouteScreenHeader title={workoutPlanLabels.loadingTitle} fallback={workoutsListPath} />
      <p
        className="max-w-sm text-[13px] leading-relaxed text-muted"
        role="status"
        aria-live="polite"
      >
        {workoutPlanLabels.loading}
      </p>
    </StatusPanel>
  )
}

interface WorkoutPlanDetailsErrorStateProps {
  message: string
  workoutsListPath: string
  onRetry: () => void
}

function WorkoutPlanDetailsErrorState({
  message,
  workoutsListPath,
  onRetry,
}: WorkoutPlanDetailsErrorStateProps) {
  return (
    <StatusPanel>
      <RouteScreenHeader title={workoutPlanLabels.loadErrorTitle} fallback={workoutsListPath} />
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className={getButtonClassName({ variant: 'primary', size: 'md', className: 'mt-5' })}
      >
        {actionLabels.retry}
      </button>
    </StatusPanel>
  )
}

interface WorkoutPlanDetailsNotFoundStateProps {
  workoutsListPath: string
  newWorkoutPath: string
}

export function WorkoutPlanDetailsNotFoundState({
  workoutsListPath,
  newWorkoutPath,
}: WorkoutPlanDetailsNotFoundStateProps) {
  return (
    <StatusPanel>
      <RouteScreenHeader title={workoutPlanLabels.notFound} fallback={workoutsListPath} />
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
        {workoutPlanLabels.notFoundDescription}
      </p>
      <div className="mt-5 flex flex-col items-center gap-3">
        <Link to={workoutsListPath} className={getButtonClassName({ variant: 'primary', size: 'md' })}>
          <BackIcon size={16} />{workoutPlanLabels.backToPlans}
        </Link>
        <Link to={newWorkoutPath} className={getButtonClassName({ variant: 'secondary', size: 'md' })}>
          {workoutPlanLabels.createNew}
        </Link>
      </div>
    </StatusPanel>
  )
}

function WorkoutPlanDetailsSuccessView({
  correctionNotes,
  ratings,
  plan,
  hasPendingWrites,
  workoutsListPath,
  workoutActivePath,
  workoutEditPath,
  onDelete,
}: {
  correctionNotes?: ReactNode
  ratings?: ReadonlyMap<string, ExerciseRatingSummary>
  plan: WorkoutPlan
  hasPendingWrites: boolean
  workoutsListPath: string
  workoutActivePath: string
  workoutEditPath: string
  onDelete: () => Promise<void>
}) {
  const summary = calculateWorkoutPlanSummary(plan)
  const focusExerciseCount = countFocusExercises(plan.blocks)

  return (
    <div className="workout-plan-details flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-start gap-3 px-4 py-6 md:max-w-2xl md:py-8">
        <RouteScreenHeader
          title={plan.nameSnapshot}
          fallback={workoutsListPath}
          action={<WorkoutPlanActions key={plan.id} planName={plan.nameSnapshot} editPath={workoutEditPath} onDelete={onDelete} />}
        />
        {hasPendingWrites && <span className="mt-1 block text-xs text-muted">{workoutDataLabels.pending}</span>}
        <DisciplineBadge disciplineKey={plan.disciplineKey} className="text-[11px]" />
        <p className="text-[13px] text-muted">{focusSkillLabels.planCount(focusExerciseCount)}</p>

        {plan.mainGoal ? (
          <p className="max-w-prose break-words text-[14px] leading-relaxed text-muted">{plan.mainGoal}</p>
        ) : null}

        <section aria-labelledby="workout-details-summary-heading" className="w-full">
          <h2
            id="workout-details-summary-heading"
            className="font-display text-[10px] font-semibold uppercase tracking-[0.12em] text-faint"
          >
            {workoutPlanLabels.summaryHeading}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            <span className="tabular-nums">{summary.blockCount}</span>{' '}
            {blockCountNoun(summary.blockCount)}
            {' · '}
            <span className="tabular-nums">{summary.exerciseCount}</span>{' '}
            {exerciseCountNoun(summary.exerciseCount)}
            {' · '}
            <span className="tabular-nums">{summary.plannedRoundCount}</span>{' '}
            {roundCountNoun(summary.plannedRoundCount)}
            {' · '}
            {workoutPlanLabels.approximately} <span className="tabular-nums">{formatEstimatedDuration(summary.estimatedTotalSeconds)}</span>
          </p>
        </section>

        {correctionNotes}

        <section aria-labelledby="workout-details-blocks-heading" className="w-full space-y-3">
          <h2
            id="workout-details-blocks-heading"
            className="font-display text-[10px] font-semibold uppercase tracking-[0.12em] text-faint"
          >
            {workoutBuilderLabels.timelineHeading}
          </h2>
          <ReadOnlyWorkoutTimeline blocks={plan.blocks} ratings={ratings} />
        </section>
      </div>
      <div className="workout-plan-start-bar mx-auto w-full max-w-lg border-t border-bd bg-bg px-4 pt-2.5 md:max-w-2xl">
        <Link
          to={workoutActivePath}
          className={getButtonClassName({
            variant: 'primary',
            size: 'lg',
            className: 'workout-plan-start chamfer-top-right w-full text-center',
          })}
        >
          <PlayIcon className="size-[18px] shrink-0" />
          {workoutPlanLabels.start}
        </Link>
      </div>
    </div>
  )
}

export function WorkoutPlanDetailsView({
  correctionNotes,
  ratings,
  loadState,
  hasPendingWrites,
  workoutsListPath,
  newWorkoutPath,
  workoutActivePath,
  workoutEditPath,
  onDelete,
  onRetry,
}: WorkoutPlanDetailsViewProps) {
  if (loadState.status === 'success') {
    return (
      <WorkoutPlanDetailsSuccessView
        correctionNotes={correctionNotes}
        ratings={ratings}
        plan={loadState.plan}
        hasPendingWrites={hasPendingWrites}
        workoutsListPath={workoutsListPath}
        workoutActivePath={workoutActivePath}
        workoutEditPath={workoutEditPath}
        onDelete={onDelete}
      />
    )
  }

  const status = loadState.status === 'loading'
    ? <WorkoutPlanDetailsLoadingState workoutsListPath={workoutsListPath} />
    : loadState.status === 'error'
      ? <WorkoutPlanDetailsErrorState message={loadState.message} workoutsListPath={workoutsListPath} onRetry={onRetry} />
      : <WorkoutPlanDetailsNotFoundState workoutsListPath={workoutsListPath} newWorkoutPath={newWorkoutPath} />

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-lg px-4 py-6 md:max-w-2xl md:py-8">{status}</div>
      </div>
    </div>
  )
}
