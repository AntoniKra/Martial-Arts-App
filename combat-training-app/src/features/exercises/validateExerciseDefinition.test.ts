import { expect, it } from 'vitest'
import { personalExercise } from '@/test/exerciseBuilders'
import { validateExerciseDefinition, validateExerciseName } from './validateExerciseDefinition'

it('keys selection, name and continuous duration errors by field', () => {
  expect(validateExerciseDefinition(personalExercise())).toEqual({})
  expect(validateExerciseDefinition(personalExercise({
    namePl: ' ', disciplines: [], blockTypes: [], defaultConfiguration: { mode: 'continuous', durationSeconds: Number.NaN },
  }))).toEqual({
    namePl: 'invalidName', disciplines: 'invalidSelection', blockTypes: 'invalidSelection', durationSeconds: 'invalidConfiguration',
  })
})

it('keys each invalid round parameter and allows a zero-length rest', () => {
  expect(validateExerciseDefinition(personalExercise({
    defaultConfiguration: { mode: 'rounds', roundCount: 1.5, roundDurationSeconds: 86401, restBetweenRoundsSeconds: -1 },
  }))).toEqual({
    roundCount: 'invalidConfiguration', roundDurationSeconds: 'invalidConfiguration', restBetweenRoundsSeconds: 'invalidConfiguration',
  })
  expect(validateExerciseDefinition(personalExercise({
    defaultConfiguration: { mode: 'rounds', roundCount: 99, roundDurationSeconds: 86400, restBetweenRoundsSeconds: 0 },
  }))).toEqual({})
})

it('validates the trimmed name used by both exercise forms', () => {
  expect(validateExerciseName(' '.repeat(5))).toEqual({ namePl: 'invalidName' })
  expect(validateExerciseName('x'.repeat(101))).toEqual({ namePl: 'invalidName' })
  expect(validateExerciseName(` ${'x'.repeat(100)} `)).toEqual({})
})
