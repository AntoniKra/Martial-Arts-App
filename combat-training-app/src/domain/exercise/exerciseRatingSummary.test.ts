import { describe, expect, it } from 'vitest'
import type { ExerciseRating } from '@/domain/workout-session/workoutSession.types'
import { sessionStep, workoutSession } from '@/test/workoutSessionBuilders'
import { summarizeExerciseRatings } from './exerciseRatingSummary'

const exerciseId = 'personal-exercise'
const ratedStep = sessionStep({ combinationId: exerciseId })

function exerciseRating(rating: number, workoutItemId = ratedStep.workoutItemId): ExerciseRating {
  return { workoutItemId, nameSnapshot: 'Old exercise name', blockType: 'technique', rating }
}

function ratedSession(id: string, workoutDate: string, rating: number) {
  return workoutSession({ id, workoutDate, stepResults: [ratedStep], exerciseRatings: [exerciseRating(rating)] })
}

describe('summarizeExerciseRatings', () => {
  it('joins by item within each session and takes the average and latest rating across workouts', () => {
    const older = ratedSession('older', '2026-11-01', 2)
    const middle = ratedSession('middle', '2026-11-02', 5)
    const newer = ratedSession('newer', '2026-11-03', 4)
    const other = workoutSession({ id: 'other', workoutDate: newer.workoutDate,
      stepResults: [sessionStep({ combinationId: 'other-exercise', nameSnapshot: 'Old exercise name' })],
      exerciseRatings: [exerciseRating(1)] })

    const summaries = summarizeExerciseRatings([newer, older, other, middle])
    expect(summaries.get(exerciseId)).toEqual({ count: 3, average: 11 / 3, latestRating: 4 })
    expect(summaries.get('other-exercise')).toEqual({ count: 1, average: null, latestRating: 1 })
  })

  it('withholds the average until there are three ratings', () => {
    const first = ratedSession('first', '2026-11-01', 3)
    const second = ratedSession('second', '2026-11-02', 4)
    expect(summarizeExerciseRatings([]).size).toBe(0)
    expect(summarizeExerciseRatings([first]).get(exerciseId)).toEqual({ count: 1, average: null, latestRating: 3 })
    expect(summarizeExerciseRatings([first, second]).get(exerciseId)).toEqual({ count: 2, average: null, latestRating: 4 })
  })

  it('counts each rated occurrence once even when it spans several rounds', () => {
    const session = workoutSession({ stepResults: [ratedStep, { ...ratedStep, playbackStepId: 'second-round' },
      sessionStep({ playbackStepId: 'second-item', workoutItemId: 'repeat', combinationId: exerciseId })],
    exerciseRatings: [exerciseRating(4, 'repeat'), exerciseRating(2)] })

    expect(summarizeExerciseRatings([session]).get(exerciseId)).toEqual({ count: 2, average: null, latestRating: 4 })
  })

  it('ignores skipped, partial-only, unrated and focus exercises', () => {
    const session = workoutSession({
      stepResults: [ratedStep,
        sessionStep({ playbackStepId: 'skipped', workoutItemId: 'skipped', combinationId: exerciseId, outcome: 'skipped', performedDurationSeconds: 0 }),
        sessionStep({ playbackStepId: 'partial', workoutItemId: 'partial', combinationId: exerciseId, outcome: 'partial', performedDurationSeconds: 25 }),
        sessionStep({ playbackStepId: 'unrated', workoutItemId: 'unrated', combinationId: exerciseId }),
        sessionStep({ playbackStepId: 'focus', workoutItemId: 'focus', combinationId: exerciseId }),
        sessionStep({ playbackStepId: 'unable', workoutItemId: 'unable', combinationId: exerciseId }),
      ],
      exerciseRatings: [exerciseRating(4), exerciseRating(1, 'skipped'), exerciseRating(2, 'partial')],
      focusRatings: [{ workoutItemId: 'focus', focusSkillId: 'skill', skillNameSnapshot: 'Skill',
        criterionSnapshot: 'Criterion', blockType: 'technique', assessment: 5, correction: null, previousCorrectionCheck: null },
      { workoutItemId: 'unable', focusSkillId: 'other-skill', skillNameSnapshot: 'Other skill',
        criterionSnapshot: 'Criterion', blockType: 'technique', assessment: 'unableToRate', correction: null, previousCorrectionCheck: null }],
    })

    expect(summarizeExerciseRatings([session]).get(exerciseId)).toEqual({ count: 1, average: null, latestRating: 4 })
  })

  it('uses the latest revision once and does not treat editing an older workout as a newer workout', () => {
    const older = ratedSession('older', '2026-11-01', 1)
    const middle = ratedSession('middle', '2026-11-02', 3)
    const newer = ratedSession('newer', '2026-11-03', 4)
    const edited = { ...older, updatedAt: '2026-11-05T10:00:00.000Z', exerciseRatings: [exerciseRating(5)] }

    expect(summarizeExerciseRatings([edited, middle, newer, older]).get(exerciseId))
      .toEqual({ count: 3, average: 4, latestRating: 4 })
    expect(summarizeExerciseRatings([older, { ...edited, exerciseRatings: [] }]).size).toBe(0)
  })

  it('ignores a rating without a library ID even if another item has the same snapshot name', () => {
    const session = workoutSession({
      stepResults: [sessionStep({ nameSnapshot: 'Old exercise name' }),
        sessionStep({ playbackStepId: 'library', workoutItemId: 'library', combinationId: exerciseId, nameSnapshot: 'Old exercise name' })],
      exerciseRatings: [exerciseRating(5)],
    })

    expect(summarizeExerciseRatings([session]).size).toBe(0)
  })
})
