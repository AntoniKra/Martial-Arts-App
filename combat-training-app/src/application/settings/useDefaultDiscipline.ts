import { useAccountSettings } from './useAccountSettings'
import type { DisciplineKey } from '@/domain/discipline/discipline.types'

export function useDefaultDiscipline() {
  const { settings, updateSettings } = useAccountSettings()
  return {
    defaultDisciplineKey: settings.defaultDisciplineKey,
    setDefaultDisciplineKey: (defaultDisciplineKey: DisciplineKey | null) => updateSettings({ defaultDisciplineKey }),
  }
}
