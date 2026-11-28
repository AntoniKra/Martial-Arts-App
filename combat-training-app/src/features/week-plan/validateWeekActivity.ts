import type { DisciplineKey } from '@/domain/discipline/discipline.types'
import type { ManualWorkoutPart, WorkoutSessionCategory } from '@/domain/workout-session/workoutSession.types'
import type { WeekActivity, Weekday } from '@/domain/week-plan/weekPlan.types'
import { scheduleLabels as labels } from './scheduleLabels'

export interface WeekActivityDraft {
  kind: WeekActivity['kind']; days: Weekday[]; anyDay: boolean; disciplineKey: DisciplineKey | ''
  startTime: string; endTime: string; parts: ManualWorkoutPart[]; clubName: string
  category: WorkoutSessionCategory; workoutPlanId: string | null; planNameSnapshot: string | null
}

export type WeekActivityField = 'days' | 'disciplineKey' | 'startTime' | 'endTime' | 'clubName' | 'workoutPlanId'
type WeekActivityErrors = Partial<Record<WeekActivityField, string>>

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/

export function validateWeekActivity(draft: WeekActivityDraft): WeekActivityErrors {
  const { kind, days } = draft
  const errors: WeekActivityErrors = {}
  if (days.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
    (!(kind === 'own' && draft.anyDay) && !days.length)) errors.days = labels.selectDay

  if (kind === 'club') {
    if (!draft.disciplineKey) errors.disciplineKey = 'Wybierz dyscyplinę.'
    if (!timePattern.test(draft.startTime)) errors.startTime = 'Podaj godzinę rozpoczęcia.'
    if (!timePattern.test(draft.endTime)) errors.endTime = 'Podaj godzinę zakończenia.'
    else if (!errors.startTime && draft.endTime <= draft.startTime) errors.endTime = 'Koniec musi być po początku.'
    if (draft.clubName.trim().length > 100) errors.clubName = 'Wpisz najwyżej 100 znaków.'
  }

  if (kind === 'own' && (draft.workoutPlanId === null) !== (draft.planNameSnapshot === null)) {
    errors.workoutPlanId = 'Wybierz ponownie plan.'
  }
  return errors
}

export function createWeekActivities(draft: WeekActivityDraft, createId: () => string): WeekActivity[] {
  const { kind, days } = draft
  const selected = [...new Set(days)]
  const targets = kind === 'own' && draft.anyDay ? [null] : selected
  return targets.map((day): WeekActivity => {
    if (kind === 'own') return { id: createId(), kind, day, category: draft.category, workoutPlanId: draft.workoutPlanId, planNameSnapshot: draft.planNameSnapshot }
    if (day === null) throw new Error('A fixed activity requires a day')
    if (kind === 'rest') return { id: createId(), kind, day }
    if (!draft.disciplineKey) throw new Error('A club activity requires a discipline')
    return { id: createId(), kind, day, disciplineKey: draft.disciplineKey, startTime: draft.startTime, endTime: draft.endTime,
      parts: [...new Set(draft.parts)], clubName: draft.clubName.trim() || null }
  })
}
