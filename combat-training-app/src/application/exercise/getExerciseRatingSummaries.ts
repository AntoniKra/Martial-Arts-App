import type { CollectionState } from '@/application/useRepositoryCollection'
import { summarizeExerciseRatings } from '@/domain/exercise/exerciseRatingSummary'
import type { WorkoutSession } from '@/domain/workout-session/workoutSession.types'

export function getExerciseRatingSummaries(sessions: CollectionState<WorkoutSession>) {
  if (sessions.status !== 'ready' || !sessions.complete || sessions.invalidDocumentIds.length > 0) return undefined

  return summarizeExerciseRatings(sessions.items)
}
