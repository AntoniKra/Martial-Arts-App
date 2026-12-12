export const workoutDataLabels = {
  exercisesLoadError: 'Nie udało się wczytać Moich ćwiczeń.',
  pending: 'Czeka na wysłanie',
  saving: 'Zapisywanie…',
  saved: 'Zapisano',
  namedSaveStatus: (name: string, status: string) => `${name} — ${status}`,
  plansLoadError: 'Nie udało się wczytać planów.',
  historyLoadError: 'Nie udało się wczytać historii.',
  planLoadError: 'Nie udało się wczytać planu. Spróbuj ponownie.',
  focusSkillsLoadError: 'Nie udało się wczytać elementów do poprawy.',
  invalidDocuments: (count: number) => `Pominięto niepoprawne dokumenty: ${count}. Pozostałe dane są dostępne.`,
} as const
