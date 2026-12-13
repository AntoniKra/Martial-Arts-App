import { useWorkoutData } from '@/application/workoutDataContext'
import type { AccountSettings, AccountSettingsPatch } from '@/domain/settings/accountSettings'

export interface AccountSettingsState {
  settings: AccountSettings
  status: 'loading' | 'ready' | 'error'
  hasPendingWrites: boolean
  updateSettings(patch: AccountSettingsPatch): void
}

export function useAccountSettings(): AccountSettingsState {
  return useWorkoutData().accountSettings
}
