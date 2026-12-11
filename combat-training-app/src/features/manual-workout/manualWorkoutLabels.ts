import { actionLabels } from '@/components/ui/actionLabels'
import { workoutFeedbackLabels } from '@/features/workout-feedback/workoutFeedbackLabels'
import type { ManualFocusError } from '@/domain/workout-session/manualWorkoutEntry'
import type { ManualWorkoutPart } from '@/domain/workout-session/workoutSession.types'
import { categoryLabel } from '@/features/week-plan/weekPlanLabels'
import { formatPolishCount } from '@/domain/language/polishPlural'

export function manualPartLabel(part: ManualWorkoutPart): string { return part === 'other' ? 'Inne' : categoryLabel(part) }
export function manualPartsLabel(parts: readonly ManualWorkoutPart[]): string { return parts.map(manualPartLabel).join(', ') }

export const manualFocusErrorLabels = {
  missingAssessment: 'Wybierz ocenę albo odznacz element do poprawy.',
  missingPlace: 'Wybierz, gdzie ćwiczyłeś.',
  duplicate: 'Każdy element do poprawy można ocenić tylko raz.',
  invalidCorrection: 'Błąd i wskazówka muszą mieć po 1–200 znaków.',
} satisfies Record<ManualFocusError, string>

export const manualWorkoutLabels = {
  add: '+ Dodaj trening spoza aplikacji', edit: 'Popraw', title: 'Trening spoza aplikacji',
  editTitle: 'Popraw trening spoza aplikacji', unavailable: 'Ten wpis można tylko usunąć.',
  missing: 'Nie znaleziono wpisu.', loading: 'Wczytywanie wpisu…', loadError: 'Nie udało się wczytać dziennika.',
  saveError: 'Nie udało się zapisać wpisu. Spróbuj ponownie.',
  date: 'Data', chooseDate: 'Wybierz datę treningu', today: 'Dziś', yesterday: 'Wczoraj', otherDate: 'Inna data', discipline: 'Dyscyplina', category: 'Co było na treningu?',
  previous: 'Jak ostatnio', usePrevious: 'Użyj', copied: 'jak ostatnio', partsHint: 'Zaznacz wszystkie części treningu. Wybierz co najmniej jedną.',
  selectedParts: (count: number) => `Wybrano: ${count}`,
  legacyPartsHint: 'Ten wpis był zapisany jako „Mieszany”. Zaznacz, co było na zajęciach.',
  duration: 'Czas trwania', minutes: 'Czas w minutach', minuteUnit: 'min', durationPresets: 'Szybki wybór minut',
  durationPreset: (minutes: number) => `${minutes} min`,
  durationHint: 'Cały trening z rozgrzewką · krok co 5 min',
  decreaseDuration: 'Zmniejsz czas o 5 minut', increaseDuration: 'Zwiększ czas o 5 minut',
  rpe: 'Wysiłek (RPE)', rpeHint: 'Oceń cały trening, nie ostatnią rundę.',
  rpeRange: 'Skala 0–10', rpeEmpty: 'Nie wybrano poziomu wysiłku', rpeSelect: 'Wybierz słupek od 0 do 10',
  rpeAdjust: 'Dotknij lub przeciągnij słupek', rpeHighAnchor: '10 · maksymalnie',
  recallTitle: (days: number) => `Ocena z pamięci · ${days} dni po treningu`,
  recall: (days: number) => `Ten trening był ${days} dni temu. RPE dostanie znaczek „z pamięci”, bo ocena po kilku dniach jest mniej dokładna.`,
  sparring: 'Szczegóły sparingu', sparringTitle: 'Sparing · rundy według intensywności',
  sparringOpened: 'Otwarto szczegóły sparingu. Podaj liczbę rund.', sparringClosed: 'Usunięto szczegóły sparingu.',
  sparringIntensities: { light: 'Lekkie', technical: 'Techniczne', hard: 'Twarde' },
  unknownRounds: 'liczba rund nieznana',
  sparringRoundCount: (count: number) => `Liczba rund: ${count}`,
  rounds: (count: number) => formatPolishCount(count, 'runda', 'rundy', 'rund'),
  totalSparringRounds: (count: number | null) => `Suma rund: ${count ?? '—'}`,
  sparringMinimum: 'Min. 1 runda', sparringHint: 'Dodaj co najmniej 1 rundę przy rodzaju sparingu, który robiłeś.',
  removeSparringRound: (intensity: string, count: string) => `Odejmij rundę · ${intensity} · ${count}`,
  addSparringRound: (intensity: string, count: string) => `Dodaj rundę · ${intensity} · ${count}`,
  note: 'Notatka do treningu', notePlaceholder: 'Np. z kim sparowałeś, co zadziałało',
  optional: 'Opcjonalnie', notePrivacy: 'Widoczne tylko w Twoim dzienniku',
  focus: 'Elementy do poprawy', focusHint: 'Oceń do 3 elementów do poprawy, nad którymi pracowałeś na tych zajęciach.',
  addFocus: 'Dodaj nowy element',
  noSkills: 'Nie masz elementów do poprawy. Dodaj jedną rzecz, nad którą pracujesz.', skillsError: 'Nie udało się wczytać elementów do poprawy. Możesz zapisać resztę wpisu bez zmian w ocenach.',
  skillsLoading: 'Wczytywanie elementów do poprawy…', place: 'Gdzie ćwiczyłeś?', choosePlace: 'Wybierz miejsce',
  newCorrection: workoutFeedbackLabels.newCorrection, retry: 'Spróbuj ponownie',
  save: 'Zapisz trening', cancel: actionLabels.cancel, back: 'Wróć do historii', discard: 'Zmiany we wpisie nie zostaną zapisane.',
  duplicateTitle: 'Masz już trening z tego dnia',
  duplicate: (name: string) => `Masz już trening „${name}” z tego dnia. To osobny trening?`,
  duplicateHint: 'Jeśli część zajęć zapisała aplikacja, wpisz tylko resztę, np. sam sparing.',
  confirmDuplicate: 'Tak, zapisz osobno', returnToEntry: 'Wróć do wpisu',
} as const

export const manualCategoryDescriptions: Record<ManualWorkoutPart, string> = {
  technique: 'Walka z cieniem, technika w parach', pads: 'Rundy na tarczach z trenerem', bag: 'Rundy na worku',
  sparring: 'Sparing w klubie', conditioning: 'Bieganie, skakanka, interwały',
  other: 'Siłownia, ćwiczenia z obciążeniem',
}
