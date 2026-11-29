import { actionLabels } from '@/components/ui/actionLabels'
import { workoutFeedbackLabels } from '@/features/workout-feedback/workoutFeedbackLabels'
import type { ManualWorkoutPart } from '@/domain/workout-session/workoutSession.types'
import { categoryLabel } from '@/features/week-plan/weekPlanLabels'

export function manualPartLabel(part: ManualWorkoutPart): string { return part === 'other' ? 'Inne' : categoryLabel(part) }
export function manualPartsLabel(parts: readonly ManualWorkoutPart[]): string { return parts.map(manualPartLabel).join(', ') }

export const manualWorkoutLabels = {
  add: '+ Dodaj trening spoza aplikacji', edit: 'Popraw', title: 'Trening spoza aplikacji',
  editTitle: 'Popraw trening spoza aplikacji', unavailable: 'Ten wpis można tylko usunąć.',
  missing: 'Nie znaleziono wpisu.', loading: 'Wczytywanie wpisu…', loadError: 'Nie udało się wczytać dziennika.',
  saveError: 'Nie udało się zapisać wpisu. Spróbuj ponownie.',
  date: 'Data', dateHint: 'Do 7 dni wstecz.', today: 'Dziś', yesterday: 'Wczoraj', discipline: 'Dyscyplina', category: 'Części zajęć',
  previous: 'Jak ostatnio:', usePrevious: 'Użyj', copied: 'jak ostatnio', partsHint: 'Zaznacz wszystkie części tych zajęć. Wybierz co najmniej jedną.',
  legacyPartsHint: 'Ten wpis był zapisany jako „Mieszany”. Zaznacz, co było na zajęciach.',
  duration: 'Czas trwania treningu', customDuration: 'Inny', minutes: 'Czas w minutach',
  rpe: 'Wysiłek (RPE)', rpeHint: 'Oceń cały trening, nie ostatnią rundę.',
  recall: (days: number) => `Ten trening był ${days} dni temu. RPE dostanie znaczek „z pamięci”, bo ocena po kilku dniach jest mniej dokładna.`,
  sparring: 'Szczegóły sparingu', sparringOpened: 'Otwarto szczegóły sparingu. Podaj liczbę rund.', sparringClosed: 'Usunięto szczegóły sparingu.',
  sparringIntensities: { light: 'Lekkie', technical: 'Techniczne', hard: 'Twarde' },
  unknownRounds: 'liczba rund nieznana',
  sparringRoundCount: (count: number) => `Liczba rund: ${count}`,
  totalSparringRounds: (count: number | null) => `Suma rund: ${count ?? '—'}`,
  removeSparringRound: (intensity: string, count: string) => `Odejmij rundę · ${intensity} · ${count}`,
  addSparringRound: (intensity: string, count: string) => `Dodaj rundę · ${intensity} · ${count}`,
  notePlaceholder: 'Czego się uczyłeś? Co poprawiał trener?', notes: 'Wcześniejsze notatki',
  focus: 'Elementy do poprawy (opcjonalnie)', focusHint: 'Oceń do 3 elementów do poprawy, nad którymi pracowałeś na tych zajęciach.',
  noSkills: 'Nie masz elementów do poprawy. Dodaj jedną rzecz, nad którą pracujesz.', skillsError: 'Nie udało się wczytać elementów do poprawy. Możesz zapisać resztę wpisu bez zmian w ocenach.',
  skillsLoading: 'Wczytywanie elementów do poprawy…', place: 'Gdzie ćwiczyłeś?', choosePlace: 'Wybierz miejsce',
  newCorrection: workoutFeedbackLabels.newCorrection, retry: 'Spróbuj ponownie',
  save: 'Zapisz', cancel: actionLabels.cancel, back: 'Wróć do historii', discard: 'Zmiany we wpisie nie zostaną zapisane.',
  duplicateTitle: 'Masz już trening z tego dnia',
  duplicate: (name: string) => `Masz już trening „${name}” z tego dnia. To osobny trening?`,
  duplicateHint: 'Jeśli część zajęć zapisała aplikacja, wpisz tylko resztę, np. sam sparing.',
  confirmDuplicate: 'Tak, zapisz osobno', returnToEntry: 'Wróć do wpisu',
} as const

export const manualCategoryDescriptions: Record<ManualWorkoutPart, string> = {
  technique: 'np. walka z cieniem, technika w parach', pads: 'np. rundy na tarczach z trenerem', bag: 'np. rundy na worku',
  sparring: 'np. sparing w klubie', conditioning: 'np. bieganie, skakanka, interwały',
  other: 'np. siłownia, ćwiczenia z obciążeniem',
}
