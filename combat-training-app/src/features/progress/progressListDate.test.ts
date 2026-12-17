import { describe, expect, it } from 'vitest'
import { formatProgressListDate } from './progressLabels'

describe('formatProgressListDate', () => {
  it('shows day and short month in the current year', () => {
    expect(formatProgressListDate('2026-12-07', 2026)).toBe('7 gru')
    expect(formatProgressListDate('2026-11-05', 2026)).toBe('5 lis')
  })

  it('adds the year outside the current one', () => {
    expect(formatProgressListDate('2025-12-07', 2026)).toBe('7 gru 2025')
  })

  it('does not shift the calendar date across time zones', () => {
    expect(formatProgressListDate('2026-01-01', 2026)).toBe('1 sty')
    expect(formatProgressListDate('2026-12-31', 2026)).toBe('31 gru')
  })
})
