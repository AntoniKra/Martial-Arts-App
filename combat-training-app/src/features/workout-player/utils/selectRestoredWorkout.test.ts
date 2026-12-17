import { describe, expect, it } from 'vitest'
import type { ActiveWorkout } from '@/application/workout/activeWorkoutRepository'
import type { PlanWorkoutSession } from '@/domain/workout-session/workoutSession.types'
import { activeQuickTimer } from '@/test/quickTimerBuilders'
import { block, roundsExercise, workoutPlan } from '@/test/workoutBuilders'
import type { ActiveWorkoutRecovery } from './resolveActiveWorkout'
import { selectRestoredWorkout } from './selectRestoredWorkout'

function planWorkout(): ActiveWorkout {
  return { ...activeQuickTimer(), source: 'plan', plan: workoutPlan([block('bag', [roundsExercise('jab', 3, 120, 30)], 'bag')]) }
}

const session = { id: 'session' } as PlanWorkoutSession
const ownPlan = { source: 'plan', planId: 'plan-1' } as const
const otherPlan = { source: 'plan', planId: 'plan-2' } as const
const quickTimer = { source: 'quickTimer' } as const

describe('selecting the stored workout for an opened player', () => {
  it('returns nothing when no workout is stored', () => {
    expect(selectRestoredWorkout({ kind: 'none' }, ownPlan)).toBeNull()
    expect(selectRestoredWorkout({ kind: 'none' }, quickTimer)).toBeNull()
  })

  it('hands an interrupted plan workout to every player so that nothing overwrites it', () => {
    const recovery: ActiveWorkoutRecovery = { kind: 'interrupted', workout: planWorkout(), session }
    expect(selectRestoredWorkout(recovery, ownPlan)).toBe(recovery)
    expect(selectRestoredWorkout(recovery, otherPlan)).toBe(recovery)
    expect(selectRestoredWorkout(recovery, quickTimer)).toBe(recovery)
  })

  it('hands an interrupted quick timer to plan players as well', () => {
    const recovery: ActiveWorkoutRecovery = { kind: 'interrupted', workout: activeQuickTimer(), session }
    expect(selectRestoredWorkout(recovery, otherPlan)).toBe(recovery)
    expect(selectRestoredWorkout(recovery, quickTimer)).toBe(recovery)
  })

  it('keeps a resumable workout in its own player only', () => {
    const plan: ActiveWorkoutRecovery = { kind: 'resume', workout: planWorkout() }
    expect(selectRestoredWorkout(plan, ownPlan)).toBe(plan)
    expect(selectRestoredWorkout(plan, otherPlan)).toBeNull()
    expect(selectRestoredWorkout(plan, quickTimer)).toBeNull()

    const timer: ActiveWorkoutRecovery = { kind: 'resume', workout: activeQuickTimer() }
    expect(selectRestoredWorkout(timer, quickTimer)).toBe(timer)
    expect(selectRestoredWorkout(timer, otherPlan)).toBeNull()
  })
})
