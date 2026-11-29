import { describe, expect, it } from 'vitest'
import { shiftCalendarDate } from '@/domain/week-plan/weekCalendar'
import { WELLBEING_QUESTIONS_VERSION, type WellbeingEntry } from '@/domain/wellbeing/wellbeing'
import { workoutSession } from '@/test/workoutSessionBuilders'
import { calculateTypicalWeek } from './typicalWeek'
import { compareWeeklyLoad, compareWeeklyWellbeing } from './weeklyNorm'
import { calculateWeeklySummary } from './weeklySummary'

const week = '2026-12-28'
const session = (date: string, load: number, rpe: number | null = 1) =>
  workoutSession({ id: date, workoutDate: date, durationSeconds: load * 60, rpe })
const previous = [session('2026-12-07', 70), session('2026-12-14', 100), session('2026-12-21', 130)]

describe('compareWeeklyLoad', () => {
  it.each([
    [131.2, 'more', 31], [115.1, 'more', 15], [115, 'typical', 15],
    [85, 'typical', -15], [84.9, 'less', -15], [58.5, 'less', -42], [0, 'less', -100],
  ])('compares %s units with the preceding three weeks before rounding', (units, category, percent) => {
    const sessions = [...previous, session(week, units)]
    expect(compareWeeklyLoad(calculateWeeklySummary(week, sessions), calculateTypicalWeek(week, sessions))).toEqual({ category, percent })
  })

  it.each([[23, 15], [17, -15]])('includes the exact boundary when load is derived from %s seconds', (seconds, percent) => {
    const sessions = [...previous.map((entry) => ({ ...entry, durationSeconds: 20 })),
      workoutSession({ workoutDate: week, durationSeconds: seconds, rpe: 1 })]
    expect(compareWeeklyLoad(calculateWeeklySummary(week, sessions), calculateTypicalWeek(week, sessions)))
      .toEqual({ category: 'typical', percent })
  })

  it('requires a typical week and complete load on both sides', () => {
    const current = calculateWeeklySummary(week, [session(week, 100)])
    const insufficient = { category: 'insufficient', percent: null }
    expect(compareWeeklyLoad(current, calculateTypicalWeek(week, [session(week, 100)]))).toEqual(insufficient)
    expect(compareWeeklyLoad(current, calculateTypicalWeek(week, [session('2026-12-07', 50, null)]))).toEqual(insufficient)
    const partial = calculateWeeklySummary(week, [session(week, 100), session('2026-12-29', 30, null)])
    expect(compareWeeklyLoad(partial, calculateTypicalWeek(week, previous))).toEqual(insufficient)
  })

  it('handles an empty selected week and a zero baseline', () => {
    const empty = calculateWeeklySummary(week, [])
    const zero = calculateTypicalWeek(week, [session('2026-12-06', 100)])
    expect(compareWeeklyLoad(empty, calculateTypicalWeek(week, previous))).toEqual({ category: 'less', percent: -100 })
    expect(compareWeeklyLoad(empty, zero)).toEqual({ category: 'typical', percent: 0 })
    expect(compareWeeklyLoad(calculateWeeklySummary(week, [session(week, 1)]), zero)).toEqual({ category: 'insufficient', percent: null })
  })
})

const at = (offset: number, answers: Partial<WellbeingEntry> = {}): WellbeingEntry => {
  const date = shiftCalendarDate(week, offset)
  const time = `${date}T09:00:00Z`
  return { date, createdAt: time, updatedAt: time, questionsVersion: WELLBEING_QUESTIONS_VERSION,
    note: null, sleep: 4, energy: 4, soreness: 4, stress: 4, ...answers }
}
const baseline = Array.from({ length: 28 }, (_, index) => at(index - 28))

describe('compareWeeklyWellbeing', () => {
  it('counts each field against the norm for that day and includes Sunday across the year', () => {
    const entries = [...baseline, at(0, { sleep: 2, soreness: 2, stress: 1 }), at(2, { sleep: 2 }),
      at(6, { sleep: 2, soreness: 2, energy: 5 }), at(7, { energy: 1, stress: 1 })]
    expect(compareWeeklyWellbeing(week, true, entries)).toEqual({
      worse: [{ field: 'sleep', days: 3 }, { field: 'soreness', days: 2 }],
      typical: ['energy', 'stress'], weekDays: 7,
    })
  })

  it('does not categorize a day before its norm is ready even if the norm becomes ready on a later day', () => {
    const older = Array.from({ length: 13 }, (_, index) => at(-22 + index))
    const entries = [...older, at(0, { sleep: 1 }), at(1, { sleep: 1 })]
    expect(compareWeeklyWellbeing(week, true, entries)).toEqual({
      worse: [], typical: ['sleep', 'energy', 'soreness', 'stress'], weekDays: 7,
    })
  })

  it('omits a week without entries and a week without a ready norm', () => {
    expect(compareWeeklyWellbeing(week, true, [...baseline, at(7)])).toBeNull()
    expect(compareWeeklyWellbeing(week, true, [at(0), at(6)])).toBeNull()
    expect(compareWeeklyWellbeing(week, true, [...baseline, at(0, { questionsVersion: 2 })])).toBeNull()
  })

  it('does not inspect entries without consent', () => {
    const entries = new Proxy([...baseline, at(0), at(1)], { get: () => { throw new Error('Wellbeing was read') } })
    expect(compareWeeklyWellbeing(week, false, entries)).toBeNull()
  })
})
