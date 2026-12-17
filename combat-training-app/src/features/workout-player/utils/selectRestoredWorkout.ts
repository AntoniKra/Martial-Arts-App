import type { ActiveWorkoutRecovery } from './resolveActiveWorkout'

export type OpenedPlayer = { source: 'plan'; planId: string } | { source: 'quickTimer' }
export type RestoredWorkout = Exclude<ActiveWorkoutRecovery, { kind: 'none' }>

/**
 * Picks the stored workout that an opened player must handle first. An interrupted workout waits
 * for an explicit decision in whichever player opens next, because a new start would overwrite
 * the single stored snapshot. A resumable workout belongs only to its own player, as before.
 */
export function selectRestoredWorkout(recovery: ActiveWorkoutRecovery, player: OpenedPlayer): RestoredWorkout | null {
  if (recovery.kind === 'none') return null
  if (recovery.kind === 'interrupted') return recovery
  if (player.source === 'quickTimer') return recovery.workout.source === 'quickTimer' ? recovery : null
  return recovery.workout.plan.id === player.planId ? recovery : null
}
