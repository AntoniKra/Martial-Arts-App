import { isMeasurementDate, parseWeightClassLabel, parseWeightKg } from '@/domain/profile/bodyWeight'
import { profileLabels as labels } from './profileLabels'

export type BodyWeightErrors = Partial<Record<'date' | 'weightKg', string>>

export function validateBodyWeightForm(date: string, input: string, today: string):
  { ok: true; weightKg: number } | { ok: false; errors: BodyWeightErrors } {
  const dateValid = isMeasurementDate(date, today)
  const weightKg = parseWeightKg(input)
  if (dateValid && weightKg !== null) return { ok: true, weightKg }

  const errors: BodyWeightErrors = {}
  if (!dateValid) errors.date = labels.invalidMeasurementDate
  if (weightKg === null) errors.weightKg = labels.invalidWeight
  return { ok: false, errors }
}

export function validateWeightClassForm(input: string):
  { ok: true; label: string | null } | { ok: false; errors: { weightClassLabel: string } } {
  const label = parseWeightClassLabel(input)
  return label === undefined ? { ok: false, errors: { weightClassLabel: labels.invalidCategory } } : { ok: true, label }
}
