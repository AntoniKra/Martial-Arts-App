import type { PersonalExercise } from '@/domain/exercise/exercise'
import { EXERCISE_TYPES } from '@/domain/exercise/exercise'
import { DISCIPLINE_LABELS_PL } from '@/domain/discipline/disciplineLabels'
import { WORKOUT_BLOCK_TYPES } from '@/domain/workout/workoutBlockLabels'

export type ExerciseDefinition = Pick<PersonalExercise, 'namePl' | 'type' | 'disciplines' | 'blockTypes' | 'defaultConfiguration'>
export type ExerciseDefinitionErrors = Partial<Record<
  'namePl' | 'type' | 'disciplines' | 'blockTypes' | 'roundCount' | 'roundDurationSeconds' | 'restBetweenRoundsSeconds' | 'durationSeconds',
  'invalidName' | 'invalidSelection' | 'invalidConfiguration'
>>

export function validateExerciseName(input: string): { namePl?: 'invalidName' } {
  const name = input.trim()
  return !name || name.length > 100 ? { namePl: 'invalidName' } : {}
}

export function validateExerciseDefinition(value: ExerciseDefinition): ExerciseDefinitionErrors {
  const errors: ExerciseDefinitionErrors = validateExerciseName(value.namePl)
  if (!EXERCISE_TYPES.includes(value.type)) errors.type = 'invalidSelection'
  if (value.disciplines.length === 0 || value.disciplines.some((key) => !(key in DISCIPLINE_LABELS_PL))
    || new Set(value.disciplines).size !== value.disciplines.length) errors.disciplines = 'invalidSelection'
  if (value.blockTypes.length === 0 || value.blockTypes.some((key) => !WORKOUT_BLOCK_TYPES.includes(key))
    || new Set(value.blockTypes).size !== value.blockTypes.length) errors.blockTypes = 'invalidSelection'
  const inRange = (number: number, min: number, max: number) => Number.isSafeInteger(number) && number >= min && number <= max
  const config = value.defaultConfiguration
  if (config.mode === 'rounds') {
    if (!inRange(config.roundCount, 1, 99)) errors.roundCount = 'invalidConfiguration'
    if (!inRange(config.roundDurationSeconds, 1, 86400)) errors.roundDurationSeconds = 'invalidConfiguration'
    if (!inRange(config.restBetweenRoundsSeconds, 0, 86400)) errors.restBetweenRoundsSeconds = 'invalidConfiguration'
  } else if (!inRange(config.durationSeconds, 1, 86400)) errors.durationSeconds = 'invalidConfiguration'
  return errors
}
