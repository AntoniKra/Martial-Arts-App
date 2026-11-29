import { shiftCalendarDate } from '@/domain/week-plan/weekCalendar'
import { categorizeWellbeing, wellbeingBaseline, WELLBEING_FIELDS, type WellbeingEntry, type WellbeingField } from '@/domain/wellbeing/wellbeing'
import type { TypicalWeek } from './typicalWeek'
import type { WeeklySummary } from './weeklySummary'

const LOAD_CHANGE_THRESHOLD = 15
const WEEK_DAYS = 7
const MIN_WORSE_DAYS = 2

export type WeeklyLoadComparison =
  | { category: 'insufficient'; percent: null }
  | { category: 'more' | 'typical' | 'less'; percent: number }

export function compareWeeklyLoad(summary: Pick<WeeklySummary, 'load' | 'workoutCount'>, typical: TypicalWeek | null): WeeklyLoadComparison {
  const baseline = typical?.loadUnits
  const current = summary.load.units ?? 0
  if (baseline == null || summary.load.knownCount < summary.workoutCount || (baseline === 0 && current > 0)) {
    return { category: 'insufficient', percent: null }
  }
  if (baseline === 0) return { category: 'typical', percent: 0 }

  const lower = baseline * (100 - LOAD_CHANGE_THRESHOLD) / 100
  const upper = baseline * (100 + LOAD_CHANGE_THRESHOLD) / 100
  // Seconds-to-minutes conversion and the three-week mean can round exact boundaries by a few ulps.
  const precision = 4 * Number.EPSILON * Math.max(current, baseline)
  const category = current > upper + precision ? 'more' : current < lower - precision ? 'less' : 'typical'
  const difference = (current - baseline) / baseline * 100
  const magnitude = Math.round(Math.abs(difference))
  return { category, percent: difference < 0 && magnitude > 0 ? -magnitude : magnitude }
}

export interface WeeklyWellbeingComparison {
  worse: { field: WellbeingField; days: number }[]
  typical: WellbeingField[]
  weekDays: number
}

export function compareWeeklyWellbeing(
  weekStart: string, consented: boolean, entries: readonly WellbeingEntry[],
): WeeklyWellbeingComparison | null {
  if (!consented) return null
  const weekEnd = shiftCalendarDate(weekStart, WEEK_DAYS - 1)
  const days = entries.filter(({ date }) => date >= weekStart && date <= weekEnd)
    .map((entry) => ({ entry, norms: wellbeingBaseline(entries, entry.date, entry.questionsVersion).norms }))
  const worse: WeeklyWellbeingComparison['worse'] = []
  const typical: WellbeingField[] = []
  for (const field of WELLBEING_FIELDS) {
    let categorized = 0
    let worseDays = 0
    for (const { entry, norms } of days) {
      const norm = norms[field]
      if (!norm) continue
      categorized++
      if (categorizeWellbeing(entry[field], norm) === 'worse') worseDays++
    }
    if (worseDays >= MIN_WORSE_DAYS) worse.push({ field, days: worseDays })
    else if (categorized > 0) typical.push(field)
  }
  return worse.length || typical.length ? { worse, typical, weekDays: WEEK_DAYS } : null
}
