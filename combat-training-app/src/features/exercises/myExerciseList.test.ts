import { describe, expect, it } from 'vitest'
import { personalExercise } from '@/test/exerciseBuilders'
import { filterMyExercises, formatMyExerciseParameters } from './myExerciseList'

describe('filterMyExercises', () => {
  const guard = personalExercise({ id: 'guard', namePl: 'Żółw → lewy sierp', disciplines: ['boxing', 'k1'] })
  const hook = personalExercise({ id: 'hook', namePl: 'Lewy sierp', disciplines: ['muay_thai'], archivedAt: '2026-11-02T10:00:00.000Z' })
  const kick = personalExercise({ id: 'kick', namePl: 'Prawy low kick', disciplines: ['k1'] })
  const exercises = [guard, hook, kick]

  it('returns all exercises in input order for an empty search and all disciplines', () => {
    expect(filterMyExercises(exercises, ' ', null)).toEqual(exercises)
  })

  it('normalizes accents, case, separators and spacing in the query and names', () => {
    expect(filterMyExercises(exercises, '  ZOLW  ->   LeWy  ', null)).toEqual([guard])
  })

  it('intersects the name and discipline filters, including secondary disciplines', () => {
    expect(filterMyExercises(exercises, 'lewy', 'k1')).toEqual([guard])
    expect(filterMyExercises(exercises, 'lewy', 'kickboxing')).toEqual([])
  })

  it('applies the same criteria to archived exercises', () => {
    expect(filterMyExercises(exercises, 'sierp', 'muay_thai')).toEqual([hook])
  })
})

describe('formatMyExerciseParameters', () => {
  it('formats continuous time, a single round and multiple rounds with rest', () => {
    expect(formatMyExerciseParameters({ mode: 'continuous', durationSeconds: 65 })).toBe('1:05')
    const rounds = { mode: 'rounds', roundCount: 1, roundDurationSeconds: 180, restBetweenRoundsSeconds: 30 } as const
    expect(formatMyExerciseParameters(rounds)).toBe('1 × 3:00')
    expect(formatMyExerciseParameters({ ...rounds, roundCount: 3 })).toBe('3 × 3:00 / 0:30')
  })
})
