import * as z from 'zod/mini'
import { THEME_PREFERENCES } from '@/domain/settings/accountSettings'
import { REST_WARNING_VALUES, ROUND_WARNING_VALUES } from '@/domain/workout-playback/workoutEndWarning'
import { WORKOUT_PREPARATION_VALUES } from '@/domain/workout-playback/workoutPreparation'
import { instantSchema } from './workoutDocumentSchemas'

const warnings = {
  roundSeconds: z.literal(ROUND_WARNING_VALUES),
  restSeconds: z.literal(REST_WARNING_VALUES),
}

const settings = z.strictObject({
  themeMode: z.enum(THEME_PREFERENCES),
  preparationSeconds: z.literal(WORKOUT_PREPARATION_VALUES),
  endWarnings: z.strictObject(warnings),
  defaultDisciplineKey: z.nullable(z.enum(['boxing', 'kickboxing', 'muay_thai', 'k1', 'mma_striking'])),
})

export const accountSettingsDocumentSchema = z.extend(settings, {
  schemaVersion: z.literal(1),
  createdAt: instantSchema,
  updatedAt: instantSchema,
})

export const accountSettingsPatchSchema = z.partial(z.extend(settings, {
  endWarnings: z.partial(z.strictObject(warnings)),
}))
