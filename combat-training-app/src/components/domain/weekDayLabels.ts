import type { WeekDayState } from './weekDayPresentation'

export const weekDayLabels = {
  states: {
    done: 'wykonany', planned: 'zaplanowany', free: 'wolne', missed: 'nie byłem', unavailable: 'plan niedostępny',
  } satisfies Record<WeekDayState, string>,
  status: (dayName: string, stateLabel: string, today: boolean) => `${dayName}: ${stateLabel}${today ? ', dziś' : ''}`,
} as const
