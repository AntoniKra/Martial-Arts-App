import { expect, it } from 'vitest'
import { profileLabels as labels } from './profileLabels'
import { validateBodyWeightForm, validateWeightClassForm } from './validateWeightForms'

const today = '2026-12-12'

it('reports body weight and date errors independently, or together', () => {
  expect(validateBodyWeightForm('2026-12-13', '70', today)).toEqual({ ok: false, errors: { date: labels.invalidMeasurementDate } })
  expect(validateBodyWeightForm(today, '20', today)).toEqual({ ok: false, errors: { weightKg: labels.invalidWeight } })
  expect(validateBodyWeightForm('', 'x', today)).toEqual({
    ok: false, errors: { date: labels.invalidMeasurementDate, weightKg: labels.invalidWeight },
  })
  expect(validateBodyWeightForm(today, ' 70,16 ', today)).toEqual({ ok: true, weightKg: 70.2 })
})

it('keys category errors and keeps clearing the optional category valid', () => {
  expect(validateWeightClassForm('x'.repeat(21))).toEqual({ ok: false, errors: { weightClassLabel: labels.invalidCategory } })
  expect(validateWeightClassForm('x'.repeat(20))).toEqual({ ok: true, label: 'x'.repeat(20) })
  expect(validateWeightClassForm('  ')).toEqual({ ok: true, label: null })
})
