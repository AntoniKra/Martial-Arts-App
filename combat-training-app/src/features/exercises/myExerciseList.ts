import type { DisciplineKey } from '@/domain/discipline/discipline.types'
import { normalizeExerciseSearch, type PersonalExercise } from '@/domain/exercise/exercise'
import { formatSecondsAsClock } from '@/domain/time/formatDuration'
import type { ExerciseConfiguration } from '@/domain/workout/workout.types'

export function filterMyExercises(exercises: readonly PersonalExercise[], query: string, discipline: DisciplineKey | null) {
  const phrase = normalizeExerciseSearch(query)
  return exercises.filter((exercise) => (discipline === null || exercise.disciplines.includes(discipline))
    && normalizeExerciseSearch(exercise.namePl).includes(phrase))
}

export function formatMyExerciseParameters(configuration: ExerciseConfiguration): string {
  if (configuration.mode === 'continuous') return formatSecondsAsClock(configuration.durationSeconds)
  const work = `${configuration.roundCount} × ${formatSecondsAsClock(configuration.roundDurationSeconds)}`
  return configuration.roundCount > 1 ? `${work} / ${formatSecondsAsClock(configuration.restBetweenRoundsSeconds)}` : work
}
