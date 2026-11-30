import { actionLabels } from '@/components/ui/actionLabels'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { formatPolishCount } from '@/domain/language/polishPlural'

const averageFormat = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function formatExerciseRatingAverage(average: number): string {
  return averageFormat.format(average)
}

export const exerciseLabels = {
  title: 'Moje ćwiczenia', name: 'Nazwa ćwiczenia', type: 'Typ ćwiczenia',
  types: { combination: 'Kombinacja', drill: 'Zadanie', continuous: 'Ćwiczenie ciągłe' },
  disciplines: 'Dyscypliny', blocks: 'Rodzaje bloku', defaults: 'Domyślne parametry',
  mode: 'Tryb', rounds: 'Rundowe', continuous: 'Ciągłe', roundCount: 'Liczba rund',
  work: 'Czas pracy (s)', rest: 'Przerwa między rundami (s)', duration: 'Czas trwania (s)',
  save: 'Zapisz ćwiczenie', cancel: actionLabels.cancel, edit: 'Edytuj', create: 'Nowe ćwiczenie',
  archive: 'Archiwizuj', restore: 'Przywróć', archived: 'Zarchiwizowane',
  remove: 'Usuń trwale', confirmDelete: 'Potwierdź trwałe usunięcie',
  referenced: 'Ćwiczenie jest używane w planie, historii lub elemencie do poprawy. Możesz je zarchiwizować.',
  identity: 'Aby zmienić typ, utwórz nowe ćwiczenie. Zapisane plany i historia zachowują swoje nazwy i parametry.',
  newFrom: 'Utwórz na podstawie', empty: 'Nie masz jeszcze własnych ćwiczeń.',
  listHeading: 'Lista ćwiczeń', disciplineFilter: 'Filtr dyscypliny',
  actions: (name: string) => `Akcje ćwiczenia: ${name}`,
  resultCount: (shown: number, total: number) => shown === total ? String(total) : `${shown} z ${total}`,
  insufficientRatings: (count: number, minimum: number) => `Za mało ocen do średniej (${count} z ${minimum})`,
  ratingSummary: (count: number, latest: number) => `średnio · ${formatPolishCount(count, 'ocena', 'oceny', 'ocen')} · ostatnio ${latest}`,
  ratingAverageCount: (count: number) => `śr. · ${count}`,
  ratingAverageLabel: (name: string, average: string, count: number) => `${name}, średnia ${average} z ${count} ocen`,
  error: 'Nie udało się zapisać zmiany. Sprawdź dane i spróbuj ponownie.',
  loadError: workoutDataLabels.exercisesLoadError, loading: 'Ładowanie Moich ćwiczeń…',
  invalid: 'Część ćwiczeń ma niepoprawne dane. Ponów odczyt; zarządzanie tym zbiorem jest zablokowane.',
  retry: 'Spróbuj ponownie', search: 'Szukaj ćwiczenia', mine: 'Moje',
  recent: 'Ostatnio używane', favorites: 'Ulubione',
  addExercise: 'Dodaj ćwiczenie', source: 'Źródło ćwiczenia', library: 'Biblioteka', custom: 'Własne ćwiczenie',
  searchPlaceholder: 'Szukaj kombinacji…', clearSearch: 'Wyczyść szukanie',
  filters: (count: number) => count > 0 ? `Filtry ćwiczeń, aktywne: ${count}` : 'Filtry ćwiczeń',
  filtersTitle: 'Filtry biblioteki', closeFilters: 'Zamknij filtry',
  categories: 'Kategorie ćwiczeń', allCategoriesShort: 'Wszystkie',
  clearFilters: 'Wyczyść filtry', namePlaceholder: 'Wpisz nazwę ćwiczenia…', next: 'Dalej',
  favorite: (name: string) => `Dodaj do ulubionych: ${name}`,
  unfavorite: (name: string) => `Usuń z ulubionych: ${name}`,
  saveToMine: 'Zapisz w Moich ćwiczeniach', planOnly: 'Tylko w tym planie',
  createFromSearch: (name: string) => `Utwórz „${name}” w Moich`,
  noResults: 'Brak wyników. Zmień frazę lub filtry.',
  invalidName: 'Podaj nazwę od 1 do 100 znaków.',
  invalidSelection: 'Wybierz co najmniej jedną dyscyplinę i jeden rodzaj bloku.',
  invalidConfiguration: 'Podaj całkowite czasy od 1 do 86400 s (przerwa może wynosić 0) i od 1 do 99 rund.',
  csv: 'Pobierz Moje ćwiczenia (CSV)',
} as const
