export const ROUND_WARNING_VALUES = [null, 5, 10, 15, 30] as const
export const REST_WARNING_VALUES = [null, 5, 10] as const

export interface WorkoutEndWarnings {
  roundSeconds: (typeof ROUND_WARNING_VALUES)[number]
  restSeconds: (typeof REST_WARNING_VALUES)[number]
}

export const DEFAULT_WORKOUT_END_WARNINGS: WorkoutEndWarnings = { roundSeconds: 10, restSeconds: 10 }
