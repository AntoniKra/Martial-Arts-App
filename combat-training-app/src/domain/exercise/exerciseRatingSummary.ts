import type { PlanWorkoutSession, WorkoutSession } from '@/domain/workout-session/workoutSession.types'

export const MIN_EXERCISE_RATINGS_FOR_AVERAGE = 3

export interface ExerciseRatingSummary {
  count: number
  average: number | null
  latestRating: number
}

export function summarizeExerciseRatings(sessions: readonly WorkoutSession[]): ReadonlyMap<string, ExerciseRatingSummary> {
  const sessionsById = new Map<string, PlanWorkoutSession>()
  for (const session of sessions) {
    if (session.source !== 'plan') continue
    const previous = sessionsById.get(session.id)
    if (!previous || previous.updatedAt <= session.updatedAt) sessionsById.set(session.id, session)
  }

  const ratingsByExercise = new Map<string, { count: number; sum: number; latestRating: number }>()
  const orderedSessions = [...sessionsById.values()].sort((a, b) =>
    a.workoutDate.localeCompare(b.workoutDate) || a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id))

  for (const session of orderedSessions) {
    if (!session.exerciseRatings.length) continue
    const ratingsByItem = new Map(session.exerciseRatings.map(({ workoutItemId, rating }) => [workoutItemId, rating]))
    for (const step of session.stepResults) {
      if (step.kind !== 'exercise' || step.outcome !== 'completed' || !step.combinationId) continue
      const rating = ratingsByItem.get(step.workoutItemId)
      if (rating === undefined) continue
      ratingsByItem.delete(step.workoutItemId)

      const totals = ratingsByExercise.get(step.combinationId)
      ratingsByExercise.set(step.combinationId, {
        count: (totals?.count ?? 0) + 1,
        sum: (totals?.sum ?? 0) + rating,
        latestRating: rating,
      })
    }
  }

  return new Map([...ratingsByExercise].map(([id, { count, sum, latestRating }]) => [id, {
    count, average: count >= MIN_EXERCISE_RATINGS_FOR_AVERAGE ? sum / count : null, latestRating,
  }]))
}
