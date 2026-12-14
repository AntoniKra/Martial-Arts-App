import * as z from 'zod/mini'
import type { AccountSettings } from '@/domain/settings/accountSettings'
import { DEFAULT_WORKOUT_END_WARNINGS } from '@/domain/workout-playback/workoutEndWarning'
import { WORKOUT_PREPARATION_DEFAULT, WORKOUT_PREPARATION_VALUES } from '@/domain/workout-playback/workoutPreparation'
import { readStoredThemeMode } from '@/features/theme/themeStorage'

export const WORKOUT_PREPARATION_STORAGE_KEY = 'combat-training.preparationSeconds'
export const WORKOUT_END_WARNING_STORAGE_KEY = 'combat-training.endWarnings'

const preparationSchema = z.literal(WORKOUT_PREPARATION_VALUES)

const legacyWarningsSchema = z.strictObject({
  round: z.enum(['off', '5', '10', '15', '30']),
  rest: z.enum(['off', '5', '10']),
})

function readLegacyPreparation() {
  try {
    const stored = localStorage.getItem(WORKOUT_PREPARATION_STORAGE_KEY)
    const parsed = preparationSchema.safeParse(Number(stored))
    return parsed.success && String(parsed.data) === stored ? parsed.data : WORKOUT_PREPARATION_DEFAULT
  } catch {
    return WORKOUT_PREPARATION_DEFAULT
  }
}

function readLegacyWarnings(): AccountSettings['endWarnings'] {
  try {
    const stored = localStorage.getItem(WORKOUT_END_WARNING_STORAGE_KEY)
    if (stored === null && localStorage.getItem('combat-training.endWarningEnabled') === 'false') {
      return { ...DEFAULT_WORKOUT_END_WARNINGS, roundSeconds: null }
    }

    const warnings = stored === null ? null : legacyWarningsSchema.safeParse(JSON.parse(stored))
    if (warnings?.success) {
      const { round, rest } = warnings.data
      return {
        roundSeconds: round === 'off' ? null : z.literal([5, 10, 15, 30]).parse(Number(round)),
        restSeconds: rest === 'off' ? null : z.literal([5, 10]).parse(Number(rest)),
      }
    }
  } catch {
    // Older preferences can be missing, malformed or inaccessible.
  }
  return { ...DEFAULT_WORKOUT_END_WARNINGS }
}

export function readLegacyAccountSettings(): AccountSettings {
  return {
    themeMode: readStoredThemeMode() ?? 'system',
    preparationSeconds: readLegacyPreparation(),
    endWarnings: readLegacyWarnings(),
    defaultDisciplineKey: null,
  }
}
