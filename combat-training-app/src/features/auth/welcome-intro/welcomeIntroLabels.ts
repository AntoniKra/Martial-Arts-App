// Text shown inside the decorative welcome intro. The intro is hidden from screen readers,
// so these labels only need to read well on screen.
export const welcomeIntroLabels = {
  round: 'Runda 3 / 3',
  roundStart: '0:03',
  phaseWork: 'Praca · Tarcze',
  phaseEnd: 'Koniec rundy',
  planTitle: 'Plan treningu · 3 bloki',
  planDuration: '38 min',
  blocks: [
    { number: '01', name: 'Rozgrzewka', spec: '8 min · ciągłe', kind: 'warmup' },
    { number: '02', name: 'Tarcze', spec: '5 × 3:00 / 1:00', kind: 'work' },
    { number: '03', name: 'Sparing', spec: '3 × 3:00 / 1:00', kind: 'sparring' },
  ],
  progressTitle: 'Postęp · ostatnie 5 tyg.',
  progressGoal: '4 / 4 cel',
  weeks: [
    { label: 'T1', height: 62 },
    { label: 'T2', height: 78 },
    { label: 'T3', height: 52 },
    { label: 'T4', height: 84 },
    { label: 'Ten', height: 96 },
  ],
  statusTime: '9:41',
} as const
