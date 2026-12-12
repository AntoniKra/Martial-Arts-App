import { workoutCompletionCountLabel } from './countLabels'

interface WorkoutCompletionCountsProps {
  counts: {
    roundsOnly?: boolean
    completedExercises: number
    plannedExercises: number
    completedRounds: number | null
    plannedRounds: number | null
  }
}

export function WorkoutCompletionCounts({ counts }: WorkoutCompletionCountsProps) {
  const [exerciseCount, exerciseUnit] = workoutCompletionCountLabel(counts.completedExercises, counts.plannedExercises, 'exercises')
  const rounds = counts.plannedRounds === null ? null : workoutCompletionCountLabel(counts.completedRounds, counts.plannedRounds, 'rounds')
  return (
    <>
      {!counts.roundsOnly && <span className="whitespace-nowrap">
        <span className="font-semibold tabular-nums text-ink">
          {exerciseCount}
        </span>{exerciseUnit}
      </span>}
      {rounds && (
        <span className="whitespace-nowrap">
          <span className="font-semibold tabular-nums text-ink">
            {rounds[0]}
          </span>{rounds[1]}
        </span>
      )}
    </>
  )
}
