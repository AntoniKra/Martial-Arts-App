import type { WeeklyLoadComparison, WeeklyWellbeingComparison } from '@/domain/weekly-summary/weeklyNorm'
import type { WellbeingField } from '@/domain/wellbeing/wellbeing'

const typical = '= Jak zwykle'
const fieldNames: Record<WellbeingField, string> = { sleep: 'sen', energy: 'energia', soreness: 'bolesność', stress: 'stres' }
const worseNames: Record<WellbeingField, string> = { sleep: 'sen gorszy', energy: 'energia gorsza', soreness: 'bolesność gorsza', stress: 'stres gorszy' }
const list = new Intl.ListFormat('pl-PL', { type: 'conjunction' })
const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('pl-PL') + text.slice(1)

export const weeklyNormLabels = {
  title: 'Na tle Twojej normy',
  load: 'Obciążenie',
  note: (consented: boolean) => `Zwykle = Twoje 3 poprzednie tygodnie${consented ? ' i Twoja norma samopoczucia' : ''}. To opis, nie porada.`,
  worse: '↓ Gorzej',
  typical,
}

export function formatWeeklyLoadComparison(comparison: WeeklyLoadComparison): string {
  switch (comparison.category) {
    case 'more': return `↑ Więcej niż zwykle +${comparison.percent}%`
    case 'less': return `↓ Mniej niż zwykle −${Math.abs(comparison.percent)}%`
    case 'typical': return typical
    case 'insufficient': return 'Za mało danych do porównania'
  }
}

export function formatWeeklyWellbeing({ worse, typical, weekDays }: WeeklyWellbeingComparison) {
  const counts = worse.map(({ field, days }, index) =>
    `${index === 0 ? `${worseNames[field]} niż zwykle` : fieldNames[field]} w ${days} z ${weekDays}${index === 0 ? ' dni' : ''}`)
  return {
    worse: counts.length ? `${capitalize(counts.join(', '))}.` : null,
    typical: typical.length ? `${capitalize(list.format(typical.map((field) => fieldNames[field])))} w Twojej normie.` : null,
  }
}
