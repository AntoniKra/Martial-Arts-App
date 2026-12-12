import { describe, expect, it } from 'vitest'

import { shortWeekdayLabel } from './weekdayLabels'

describe('shortWeekdayLabel', () => {
  it.each([
    ['2026-11-16', 'Pn'], ['2026-11-17', 'Wt'], ['2026-11-18', 'Śr'], ['2026-11-19', 'Cz'],
    ['2026-11-20', 'Pt'], ['2026-11-21', 'So'], ['2026-11-22', 'Nd'],
  ])('formats %s using the shared weekday abbreviation', (date, label) => {
    expect(shortWeekdayLabel(new Date(date))).toBe(label)
  })
})
