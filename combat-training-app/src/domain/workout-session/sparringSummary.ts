import type { WorkoutSession } from './workoutSession.types'

export function summarizeSparring(sessions: readonly WorkoutSession[]) {
  const summary = {
    rounds: 0, roundsUnknownCount: 0, hardRounds: 0, hardRoundsUnknownCount: 0,
    workoutCount: 0, intensityKnownCount: 0,
  }
  for (const session of sessions) {
    const entries = session.sparring.filter(({ rounds }) => rounds === null || rounds > 0)
    if (!entries.length) continue
    summary.workoutCount++
    if (entries.every(({ intensity }) => intensity !== null)) summary.intensityKnownCount++
    if (entries.some(({ rounds }) => rounds === null)) summary.roundsUnknownCount++
    if (entries.some(({ rounds, intensity }) => rounds === null && intensity === 'hard')) summary.hardRoundsUnknownCount++
    for (const { rounds, intensity } of entries) {
      summary.rounds += rounds ?? 0
      if (intensity === 'hard') summary.hardRounds += rounds ?? 0
    }
  }
  return summary
}

export type SparringSummary = ReturnType<typeof summarizeSparring>
