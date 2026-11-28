import { describe, expect, it } from 'vitest'
import { createWeekActivities, validateWeekActivity, type WeekActivityDraft } from './validateWeekActivity'

const draft: WeekActivityDraft = { kind: 'club', days: [1, 3], anyDay: false, disciplineKey: 'muay_thai', startTime: '19:00', endTime: '20:30',
  parts: ['technique'], clubName: ' Club ', category: 'bag', workoutPlanId: null, planNameSnapshot: null }
describe('week activity form validation', () => {
  it('creates separate recurring weekdays with trimmed optional club and unique ids', () => {
    let id = 0
    expect(validateWeekActivity(draft)).toEqual({})
    const items = createWeekActivities(draft, () => String(++id))
    expect(items).toEqual([1, 3].map((day, index) => ({ id: String(index + 1), kind: 'club', day, disciplineKey: 'muay_thai',
      startTime: '19:00', endTime: '20:30', parts: ['technique'], clubName: 'Club' })))
  })
  it('reports each invalid club field in the same attempt', () => {
    expect(validateWeekActivity({ ...draft, days: [], disciplineKey: '', startTime: '', endTime: '', clubName: 'x'.repeat(101) })).toEqual({
      days: 'Wybierz dzień',
      disciplineKey: 'Wybierz dyscyplinę.',
      startTime: 'Podaj godzinę rozpoczęcia.',
      endTime: 'Podaj godzinę zakończenia.',
      clubName: 'Wpisz najwyżej 100 znaków.',
    })
  })
  it('checks each time format before comparing the two times', () => {
    expect(validateWeekActivity({ ...draft, startTime: '29:00' })).toEqual({ startTime: 'Podaj godzinę rozpoczęcia.' })
    expect(validateWeekActivity({ ...draft, endTime: '20:60' })).toEqual({ endTime: 'Podaj godzinę zakończenia.' })
  })
  it.each(['18:00', '19:00'])('marks only the end time when it is %s', (endTime) => {
    expect(validateWeekActivity({ ...draft, endTime })).toEqual({ endTime: 'Koniec musi być po początku.' })
  })
  it('marks the linked plan if its ID and name do not agree', () => {
    expect(validateWeekActivity({ ...draft, kind: 'own', workoutPlanId: 'plan' })).toEqual({ workoutPlanId: 'Wybierz ponownie plan.' })
  })
  it('creates a flexible own workout or a rest day without club fields', () => {
    const flexible = { ...draft, kind: 'own', anyDay: true, days: [], disciplineKey: '', startTime: '', endTime: '' } satisfies WeekActivityDraft
    expect(validateWeekActivity(flexible)).toEqual({})
    expect(createWeekActivities(flexible, () => 'id')).toEqual([
      { id: 'id', kind: 'own', day: null, category: 'bag', workoutPlanId: null, planNameSnapshot: null },
    ])
    expect(createWeekActivities({ ...draft, kind: 'rest', days: [2] }, () => 'id')).toEqual([{ id: 'id', kind: 'rest', day: 2 }])
  })
})
