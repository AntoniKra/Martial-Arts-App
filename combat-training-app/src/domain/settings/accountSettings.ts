import type { DisciplineKey } from '@/domain/discipline/discipline.types'
import type { WorkoutEndWarnings } from '@/domain/workout-playback/workoutEndWarning'
import type { WorkoutPreparation } from '@/domain/workout-playback/workoutPreparation'

export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]

export interface AccountSettings {
  themeMode: ThemePreference
  preparationSeconds: WorkoutPreparation
  endWarnings: WorkoutEndWarnings
  defaultDisciplineKey: DisciplineKey | null
}

export type WorkoutTimerSettings = Pick<AccountSettings, 'preparationSeconds' | 'endWarnings'>

export type AccountSettingsPatch = Partial<Omit<AccountSettings, 'endWarnings'>> & {
  endWarnings?: Partial<WorkoutEndWarnings>
}
