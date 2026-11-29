import { expect, it } from 'vitest'
import { formatSparringRounds } from './sparringSummaryLabels'

const rounds = { rounds: 12, hardRounds: 4, roundsUnknownCount: 0, hardRoundsUnknownCount: 0, workoutCount: 2, intensityKnownCount: 2 }

it('formats both counts in a single row or as a total and detail', () => {
  expect(formatSparringRounds(rounds)).toEqual({ total: '12', inline: '12 · 4 twarde', detail: 'w tym 4 twarde' })
  expect(formatSparringRounds({ ...rounds, hardRounds: 1 }).inline).toBe('12 · 1 twarda')
  expect(formatSparringRounds({ ...rounds, rounds: 0, hardRounds: 0 }).inline).toBe('0 · 0 twardych')
})

it('qualifies each count independently when some round counts are missing', () => {
  expect(formatSparringRounds({ ...rounds, roundsUnknownCount: 1 }).inline).toBe('co najmniej 12 · 4 twarde')
  expect(formatSparringRounds({ ...rounds, roundsUnknownCount: 1, hardRoundsUnknownCount: 1 }).inline)
    .toBe('co najmniej 12 · co najmniej 4 twarde')
  expect(formatSparringRounds({ ...rounds, rounds: 0, hardRounds: 0, roundsUnknownCount: 1, hardRoundsUnknownCount: 1 }).inline)
    .toBe('Brak danych · liczba twardych nieznana')
})
