import { describe, expect, it } from 'vitest'
import { rebaseWeekChange } from './reconcileWeekChange'
import { generateScheduledWeek, removeScheduledWeekItem } from './scheduledWeek'
import { selectWeekGoalProgress } from './weekPlanProgress'
import type { ScheduledWeekItem } from './weekPlan.types'

const week = '2026-12-07'
const now = new Date('2026-12-11T12:00:00Z')
const base = generateScheduledWeek(week, undefined, now)
const workout: ScheduledWeekItem = {
  id: 'workout', kind: 'own', day: 0, category: 'bag', workoutPlanId: null, planNameSnapshot: null, omitted: false,
}
const rest: ScheduledWeekItem = { id: 'rest', kind: 'rest', day: 4, omitted: false }

describe('rebaseWeekChange', () => {
  it('applies local removal, edit and addition while retaining a concurrent entry and target change', () => {
    const edited = { ...workout, day: 1 } as const
    const added = { ...rest, id: 'local-rest' }
    const concurrent = { ...workout, id: 'concurrent' }
    const before = { ...base, schedule: [workout, rest], targetCount: 1 }
    const after = { ...base, schedule: [edited, added], targetCount: 2 }
    const fresh = { ...base, schedule: [workout, rest, concurrent], targetCount: 3, revision: 3 }

    expect(rebaseWeekChange(before, after, fresh, now)).toMatchObject({
      schedule: [concurrent, edited, added], targetCount: 4, revision: 3, updatedAt: now.toISOString(),
    })
  })

  it.each([[5, 2, 1, 0], [1, 5, 13, 14]])('keeps the merged goal within its limits', (before, after, fresh, expected) => {
    expect(rebaseWeekChange({ ...base, targetCount: before }, { ...base, targetCount: after },
      { ...base, targetCount: fresh }, now).targetCount).toBe(expected)
  })

  it('rejects concurrent additions that together exceed the item limit', () => {
    const fresh = { ...base, schedule: Array.from({ length: 14 }, (_, index) => ({ ...rest, id: String(index) })) }
    expect(() => rebaseWeekChange(base, { ...base, schedule: [workout] }, fresh, now)).toThrow('Week plan item limit exceeded')
  })
})

describe('scheduled week goal', () => {
  it('keeps the goal when removing a rest day and clears it when removing the final workout', () => {
    const plan = { ...base, schedule: [rest, workout], targetCount: 1 }
    expect(removeScheduledWeekItem(plan, rest)).toEqual({ schedule: [workout], targetCount: 1 })
    expect(removeScheduledWeekItem(plan, workout)).toEqual({ schedule: [rest], targetCount: 0 })
    expect(removeScheduledWeekItem({ ...plan, targetCount: 0 }, workout).targetCount).toBe(0)
  })

  it('bounds the progress bar and does not display a negative remainder', () => {
    expect(selectWeekGoalProgress(1, 3)).toEqual({ barValue: 1, remaining: 2 })
    expect(selectWeekGoalProgress(4, 3)).toEqual({ barValue: 3, remaining: 0 })
    expect(selectWeekGoalProgress(2, 0)).toEqual({ barValue: 0, remaining: 0 })
  })
})
