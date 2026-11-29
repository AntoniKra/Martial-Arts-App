import type { SparringSummary } from '@/domain/workout-session/sparringSummary'
import { polishPlural } from '@/domain/language/polishPlural'
import { workoutCountNoun } from '@/domain/workout/workoutCountLabels'

export const sparringSummaryLabels = {
  rounds: 'Rundy sparingu',
  intensityCoverage: (known: number, total: number) => `Intensywność znana w ${known} z ${total} ${workoutCountNoun(total, 'genitive')} ze sparingiem`,
  unknownRounds: (count: number) => `W ${count} ${workoutCountNoun(count, 'locative')} liczba rund nieznana.`,
  hardRoundsUnknown: (count: number) => `Twardy sparing bez liczby rund w ${count} ${workoutCountNoun(count, 'locative')}.`,
} as const

const countFormatter = new Intl.NumberFormat('pl-PL')

export function formatSparringRounds({ rounds, roundsUnknownCount, hardRounds, hardRoundsUnknownCount }: SparringSummary) {
  const total = roundsUnknownCount === 0 ? countFormatter.format(rounds)
    : rounds === 0 ? 'Brak danych' : `co najmniej ${countFormatter.format(rounds)}`
  const adjective = polishPlural(hardRounds, 'twarda', 'twarde', 'twardych')
  const hardCount = `${countFormatter.format(hardRounds)} ${adjective}`
  const hardUnknown = hardRoundsUnknownCount > 0 && hardRounds === 0
  const hard = hardUnknown ? 'liczba twardych nieznana' : hardRoundsUnknownCount > 0 ? `co najmniej ${hardCount}` : hardCount
  return { total, inline: `${total} · ${hard}`, detail: hardUnknown ? hard : `w tym ${hard}` }
}
