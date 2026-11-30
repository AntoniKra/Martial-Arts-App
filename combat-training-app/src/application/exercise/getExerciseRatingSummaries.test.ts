import { describe, expect, it } from 'vitest'
import type { CollectionState } from '@/application/useRepositoryCollection'
import type { WorkoutSession } from '@/domain/workout-session/workoutSession.types'
import { sessionStep, workoutSession } from '@/test/workoutSessionBuilders'
import { getExerciseRatingSummaries } from './getExerciseRatingSummaries'

const step = sessionStep({ combinationId: 'library-exercise' })
const history: CollectionState<WorkoutSession> = {
  status: 'ready',
  complete: true,
  fromCache: false,
  hasPendingWrites: false,
  pendingIds: new Set(),
  invalidDocumentIds: [],
  items: [3, 4, 4].map((rating, index) => workoutSession({
    id: `session-${index}`,
    stepResults: [step],
    exerciseRatings: [{ workoutItemId: step.workoutItemId, nameSnapshot: step.nameSnapshot, blockType: step.blockType, rating }],
  })),
}

describe('getExerciseRatingSummaries', () => {
  it('summarizes ratings from a complete session history', () => {
    const summary = getExerciseRatingSummaries(history)?.get('library-exercise')
    expect(summary?.average).toBeCloseTo(3.67)
    expect(summary?.count).toBe(3)
  })

  it.each<Partial<CollectionState<WorkoutSession>>>([
    { status: 'loading' },
    { status: 'error' },
    { complete: false },
    { invalidDocumentIds: ['invalid-session'] },
  ])('withholds ratings for history with %o', (state) => {
    expect(getExerciseRatingSummaries({ ...history, ...state })).toBeUndefined()
  })
})
