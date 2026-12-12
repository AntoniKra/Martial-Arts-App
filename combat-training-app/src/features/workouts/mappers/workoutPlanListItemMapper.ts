import { calculateWorkoutPlanSummary } from '@/domain/workout/workoutCalculations'
import { formatEstimatedDuration } from '@/domain/time/formatDuration'
import type { WorkoutPlan } from '@/domain/workout/workout.types'
import type { WorkoutPlanListItem } from '@/features/workouts/types/workoutsView.types'

export function mapWorkoutPlanToListItem(plan: WorkoutPlan, hasPendingWrites = false): WorkoutPlanListItem {
  const summary = calculateWorkoutPlanSummary(plan)

  return {
    id: plan.id,
    hasPendingWrites,
    name: plan.nameSnapshot,
    disciplineKey: plan.disciplineKey,
    goal: plan.mainGoal,
    exerciseCount: summary.exerciseCount,
    roundCount: summary.plannedRoundCount,
    estimatedDurationLabelPl: formatEstimatedDuration(summary.estimatedTotalSeconds),
    createdAt: plan.createdAt,
  }
}

export function mapWorkoutPlansToListItems(plans: readonly WorkoutPlan[], pendingIds: ReadonlySet<string>): WorkoutPlanListItem[] {
  return plans
    .map((plan) => mapWorkoutPlanToListItem(plan, pendingIds.has(plan.id)))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
}
