export const weekdays = [
  { day: 0, short: 'Pn', name: 'Poniedziałek' }, { day: 1, short: 'Wt', name: 'Wtorek' },
  { day: 2, short: 'Śr', name: 'Środa' }, { day: 3, short: 'Cz', name: 'Czwartek' },
  { day: 4, short: 'Pt', name: 'Piątek' }, { day: 5, short: 'So', name: 'Sobota' }, { day: 6, short: 'Nd', name: 'Niedziela' },
] as const
export function shortWeekdayLabel(date: Date): string {
  return weekdays[(date.getUTCDay() + 6) % 7].short
}
