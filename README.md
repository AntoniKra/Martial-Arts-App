# Combat Training

Progresywna aplikacja internetowa (PWA) do planowania, prowadzenia i analizy treningów sportów walki: boks, kickboxing, Muay Thai, K-1 i MMA w stójce. Projekt pracy inżynierskiej w architekturze chmurowej (BaaS).

**Wersja produkcyjna:** https://combat-training-830fb.web.app

![Ekran powitalny na telefonie i na komputerze](combat-training-app/docs/screenshots/readme/ekran-powitalny.webp)

## Co potrafi

- **Plany treningów:** kreator z blokami, rundami i przerwami, do 3 ćwiczeń celu w planie.
- **Odtwarzacz rund:** timer liczy czas z terminu końca, więc zostaje poprawny po wygaszeniu ekranu. Ma sygnały dźwiękowe, ±15 s, pauzę i wznowienie po odświeżeniu strony.
- **Trzy drogi do dziennika:** trening według planu, szybki stoper interwałowy i ręczny wpis treningu wykonanego poza aplikacją.
- **Po treningu:** ocena ćwiczeń celu w skali 1–5, elementy do poprawy z notatką „problem i poprawka”, RPE i intensywność sparingu.
- **Analiza:** plan tygodnia, podsumowanie tygodnia, obciążenie na tle własnej normy, wykres 12 tygodni i trend elementów do poprawy.
- **Profil:** masa ciała i samopoczucie (za osobną zgodą), statystyki, eksport danych do JSON i CSV oraz usunięcie konta ze wszystkimi danymi.
- **PWA:** instalacja na telefonie, praca bez sieci, zapis treningu bez sieci z wysłaniem po powrocie połączenia, motyw jasny i ciemny.
- **Konto:** e-mail i hasło z potwierdzeniem adresu i resetem hasła albo konto Google.

## Technologie

| Obszar | Rozwiązanie |
| --- | --- |
| Interfejs | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Zaplecze | Firebase: Authentication, Cloud Firestore (Warszawa, tryb offline), Hosting |
| Dane | Walidacja `zod/mini` na granicy infrastruktury, reguły Firestore z testami izolacji kont |
| PWA | `vite-plugin-pwa` (Workbox) |
| Testy | Vitest (jednostkowe), `@firebase/rules-unit-testing` (reguły), Playwright (E2E na trzech rozmiarach okna) |
| CI/CD | GitHub Actions: sprawdzenie każdego pull requesta, podgląd na osobnym kanale i automatyczne wdrożenie po scaleniu |

Decyzje architektoniczne są zapisane jako ADR w [`combat-training-app/docs/adr`](combat-training-app/docs/adr/).

## Katalogi

- `combat-training-app` — właściwa aplikacja i jedyne miejsce zmian. Uruchomienie i testy opisuje [README aplikacji](combat-training-app/README.md).
- `_DO_NOT_EDIT_figma-reference` — pierwszy prototyp z Figma Make, tylko do odczytu.

## Zasady pracy

1. Przeczytaj `AGENTS.md`: zasady pracy dla agentów (Claude Code, Codex, Cursor, Antigravity) i ludzi.
2. Uruchom aplikację według `combat-training-app/README.md`.
3. Każde zadanie to osobna gałąź i pull request. `main` zmienia się tylko przez scalenie pull requesta.
