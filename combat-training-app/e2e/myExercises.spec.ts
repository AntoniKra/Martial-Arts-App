import AxeBuilder from '@axe-core/playwright'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import type { Page, TestInfo } from '@playwright/test'
import { sessionStep, workoutSession } from '../src/test/workoutSessionBuilders'
import { expect, setExerciseValue, test } from './fixtures'

const exerciseName = 'Żółw → lewy sierp'
const skillName = 'Powrót do gardy Żółwia'
const exerciseMenu = (page: Page, name: string) => page.getByRole('button', { name: `Akcje ćwiczenia: ${name}`, exact: true })
const menuAction = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true })
async function beginPlan(page: Page, name: string) {
  await page.getByRole('radio', { name: 'Boks', exact: true }).check()
  await page.getByRole('textbox', { name: 'Nazwa planu' }).fill(name)
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
  await page.getByRole('group', { name: 'Pierwszy blok', exact: true }).getByRole('button', { name: 'Technika', exact: true }).click()
  await page.getByRole('button', { name: 'Dodaj ćwiczenie do bloku 1 — Technika', exact: true }).click()
}
async function toggleLibraryFilter(page: Page, name: string) {
  await page.getByRole('button', { name: /^Filtry ćwiczeń/ }).click()
  await page.getByRole('dialog', { name: 'Filtry biblioteki', exact: true }).getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: 'Zamknij filtry', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Filtry biblioteki', exact: true })).toHaveCount(0)
}
async function accessible(page: Page) {
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(({ impact }) => impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
async function capture(page: Page, info: TestInfo, name: string) {
  const folder = process.env.MY_EXERCISES_SCREENSHOTS
  if (!folder || info.project.name !== 'phone') return
  await mkdir(folder, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  const viewport = page.viewportSize()
  const file = path.join(folder, `${name}-${viewport?.width}x${viewport?.height}.png`)
  await page.screenshot({ path: file, fullPage: true })
  await info.attach(name, { path: file, contentType: 'image/png' })
}

test('shows the average of optional workout ratings on the matching personal exercise card', async ({ app, page }, info) => {
  await app.open('/exercises')
  const otherName = 'Uniki z zejściem z linii'
  for (const name of [exerciseName, otherName]) {
    await page.getByRole('button', { name: 'Nowe ćwiczenie', exact: true }).click()
    await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill(name)
    await page.getByRole('button', { name: 'Zapisz ćwiczenie', exact: true }).click()
    await expect(exerciseMenu(page, name)).toBeVisible()
  }
  await expect.poll(async () => (await app.readExercises()).length).toBe(2)
  const exercises = await app.readExercises()
  const rows = page.getByRole('list', { name: 'Moje ćwiczenia', exact: true }).getByRole('listitem')
  const card = (name: string) => rows.filter({ has: page.getByRole('heading', { name, exact: true }) })
  const average = () => card(exerciseName).getByText(/średnio ·/)
  const threshold = (name: string, count: number) => card(name).getByText(`Za mało ocen do średniej (${count} z 3)`, { exact: true })
  await expect(card(exerciseName).getByText(/średnio ·|Za mało ocen/)).toHaveCount(0)

  function entry(day: number, rating: number | null, name = exerciseName) {
    const workoutDate = `2026-11-${day}`
    const step = sessionStep({ combinationId: exercises.find((exercise) => exercise.namePl === name)?.id,
      nameSnapshot: 'Dawna nazwa ćwiczenia' })
    return workoutSession({ id: `rating-${name === exerciseName ? 'main' : 'other'}-${day}`, workoutDate,
      startedAt: `${workoutDate}T10:00:00.000Z`, completedAt: `${workoutDate}T10:01:00.000Z`, stepResults: [step],
      exerciseRatings: rating === null ? [] : [{ workoutItemId: step.workoutItemId, nameSnapshot: step.nameSnapshot,
        blockType: step.blockType, rating }] })
  }

  await app.seedSession(entry(10, 3))
  await expect(threshold(exerciseName, 1)).toBeVisible()
  const third = entry(12, null)
  await app.seedSession(third)
  await app.seedSession(entry(11, 4))
  await expect(threshold(exerciseName, 2)).toBeVisible()
  await expect(average()).toHaveCount(0)

  await app.open(`/workout-sessions/${third.id}/feedback`)
  await page.getByRole('button', { name: /Pozostałe ćwiczenia/ }).click()
  await page.getByRole('radio', { name: /^4 / }).check()
  await page.getByRole('button', { name: 'Zapisz oceny', exact: true }).click()
  await expect(page).toHaveURL(/\/progress\?tab=history$/)
  await expect.poll(async () => (await app.readSessions()).find((session) => session.id === third.id))
    .toMatchObject({ exerciseRatings: [{ rating: 4 }] })
  await app.open('/exercises')
  await expect(average()).toHaveText('średnio · 3 oceny · ostatnio 4')
  await expect(card(exerciseName).getByText('3,7', { exact: true })).toBeVisible()
  await expect(threshold(exerciseName, 2)).toHaveCount(0)
  await expect(card(otherName).getByText(/średnio ·|Za mało ocen/)).toHaveCount(0)

  for (const entryToSeed of [entry(13, 3), entry(14, 5), entry(15, 4), entry(14, 3, otherName), entry(15, 4, otherName)]) {
    await app.seedSession(entryToSeed)
  }
  await expect(average()).toHaveText('średnio · 6 ocen · ostatnio 4')
  await expect(card(exerciseName).getByText('3,8', { exact: true })).toBeVisible()
  await expect(threshold(otherName, 2)).toBeVisible()
  const bars = card(exerciseName).locator('p').filter({ hasText: /średnio ·/ }).locator('[aria-hidden="true"] > span')
  await expect(bars).toHaveCount(5)
  await expect(bars.and(page.locator('.bg-crimson'))).toHaveCount(4)
  for (const theme of ['dark', 'light'] as const) {
    await app.setTheme(theme)
    await accessible(page)
    if (process.env.MY_EXERCISES_SCREENSHOTS && info.project.name === 'phone' && info.repeatEachIndex === 0) {
      await page.setViewportSize({ width: 390, height: 844 })
      await capture(page, info, `exercise-rating-average-${theme}`)
    }
  }
})

test('reuses a personal exercise across two rated plans, keeps one focus trend and preserves history after editing and archiving', async ({ app, page }, info) => {
  test.setTimeout(90_000)
  await app.open('/workouts/new')
  await beginPlan(page, 'Plan A')
  await page.getByRole('radio', { name: 'Własne ćwiczenie', exact: true }).click()
  await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill(exerciseName)
  await expect(page.getByRole('switch', { name: 'Zapisz w Moich ćwiczeniach', exact: true })).toBeChecked()
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await page.getByRole('radio', { name: 'Ciągłe', exact: true }).check()
  await setExerciseValue(page, 'Czas', '0:05')
  await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()
  await page.getByRole('button', { name: /^Akcje ćwiczenia / }).click()
  await page.getByRole('switch', { name: 'Element do poprawy · Oceniaj po treningu', exact: true }).click()
  await page.getByRole('radio', { name: /^Nowy element do poprawy/ }).check()
  await page.getByRole('textbox', { name: 'Nazwa', exact: true }).fill(skillName)
  await page.getByRole('textbox', { name: 'Cel', exact: true }).fill('Ręka wraca do brody.')
  await page.getByRole('button', { name: 'Zapisz element', exact: true }).click()
  await app.savePlan()
  // Wait for the emulator to receive the plan, exercise and focus skill instead of reading right after the click.
  await expect.poll(async () => [(await app.readPlans()).length, (await app.readExercises()).length, (await app.readFocusSkills()).length]).toEqual([1, 1, 1])
  const firstPlan = (await app.readPlans())[0]
  const [personal] = await app.readExercises()
  const [skill] = await app.readFocusSkills()
  expect(skill.exerciseId).toBe(personal.id)
  expect(firstPlan.blocks[0].items[0]).toMatchObject({ combinationId: personal.id, exerciseNameSnapshot: exerciseName })
  await app.open(`/workouts/${firstPlan.id}`)
  await app.openPlayer(); await app.freezeClock(); await app.startWorkout()
  await page.clock.fastForward(5_000); await app.expectWorkoutSaved()
  await page.getByRole('article', { name: skillName, exact: true }).getByRole('radio', { name: /^3 / }).check()
  await page.getByRole('button', { name: 'Zapisz oceny', exact: true }).click()
  await expect(page).toHaveURL(/\/progress\?tab=history$/)

  await app.open('/workouts/new'); await beginPlan(page, 'Plan B')
  await expect(page.getByRole('region', { name: 'Ostatnio używane', exact: true })).toContainText(exerciseName)
  await page.getByRole('searchbox', { name: 'Szukaj ćwiczenia', exact: true }).fill('ZOLW lewy SIERP')
  await page.getByRole('button', { name: exerciseName, exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Ciągłe', exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: /^Czas: / })).toHaveText('0:05')
  await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()
  await page.getByRole('button', { name: /^Akcje ćwiczenia / }).click()
  await page.getByRole('switch', { name: 'Element do poprawy · Oceniaj po treningu', exact: true }).click()
  await page.getByRole('radio', { name: new RegExp(`^${skillName}`) }).check()
  await app.savePlan()
  await expect.poll(async () => (await app.readPlans()).some((plan) => plan.customName === 'Plan B'), { timeout: 10_000 }).toBe(true)
  const secondPlan = (await app.readPlans()).find((plan) => plan.customName === 'Plan B')!
  expect(secondPlan.blocks[0].items[0]).toMatchObject({ combinationId: personal.id, focusSkillId: skill.id })
  await app.open(`/workouts/${secondPlan.id}`)
  await app.openPlayer(); await app.startWorkout()
  await page.clock.fastForward(5_000); await app.expectWorkoutSaved()
  await expect(page.getByText(/Ostatnio 3\/5 · 3.11/)).toBeVisible()
  await page.getByRole('article', { name: skillName, exact: true }).getByRole('radio', { name: /^4 / }).check()
  await capture(page, info, 'previous-assessment')
  await page.getByRole('button', { name: 'Zapisz oceny', exact: true }).click()
  await expect(page).toHaveURL(/\/progress\?tab=history$/)
  await expect.poll(async () => (await app.readSessions()).filter((session) => session.source === 'plan')
    .flatMap((session) => session.focusRatings).filter((rating) => rating.assessment !== null).length).toBe(2)
  await app.open('/progress')
  await page.getByRole('link', { name: new RegExp(skillName) }).click()
  await expect(page.getByText('Oceny: 3, 4', { exact: true })).toBeVisible()
  await expect(page.getByText(`Powiązane ćwiczenie: ${exerciseName}`, { exact: true })).toBeVisible()
  await capture(page, info, 'one-focus-trend')

  await app.open('/exercises')
  const row = page.getByRole('list', { name: 'Moje ćwiczenia', exact: true }).getByRole('listitem')
  await exerciseMenu(page, exerciseName).click()
  await menuAction(page, 'Edytuj').click()
  await expect(page.getByRole('combobox', { name: 'Typ ćwiczenia', exact: true })).toBeDisabled()
  await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill('Nowa nazwa Żółwia')
  await page.getByRole('button', { name: 'Zapisz ćwiczenie', exact: true }).click()
  await expect(row.getByRole('heading', { name: 'Nowa nazwa Żółwia', exact: true })).toBeVisible()
  expect((await app.readSessions()).filter((session) => session.source === 'plan').map((session) => session.stepResults[0].nameSnapshot)).toEqual([exerciseName, exerciseName])
  for (const theme of ['dark', 'light'] as const) {
    await app.setTheme(theme); await accessible(page); await capture(page, info, `my-exercises-${theme}`)
  }
  await exerciseMenu(page, 'Nowa nazwa Żółwia').click()
  await menuAction(page, 'Archiwizuj').click()
  await expect(row).toHaveCount(0)
  await page.getByText('Zarchiwizowane', { exact: true }).click()
  await expect(page.getByText(/^Ćwiczenie jest używane w planie/)).toBeVisible()
  await exerciseMenu(page, 'Nowa nazwa Żółwia').click()
  await expect(menuAction(page, 'Edytuj')).toHaveCount(0)
  await expect(menuAction(page, 'Usuń trwale')).toHaveCount(0)
  await expect(menuAction(page, 'Utwórz na podstawie')).toBeEnabled()
  await menuAction(page, 'Przywróć').click()
  await expect(row.getByRole('heading', { name: 'Nowa nazwa Żółwia', exact: true })).toBeVisible()
})

test('stars a builtin into Moje as a favourite, keeps the copy when unstarred, archives offline and permanently deletes only an unused copy', async ({ app, page, context }, info) => {
  const name = 'Lewy prosty → prawy prosty'
  await app.open('/workouts/new'); await beginPlan(page, 'Copy draft')
  await page.getByRole('button', { name: `Dodaj do ulubionych: ${name}`, exact: true }).click()
  const favorites = page.getByRole('region', { name: 'Ulubione', exact: true })
  await expect(favorites.getByRole('button', { name: `Usuń z ulubionych: ${name}`, exact: true })).toHaveAttribute('aria-pressed', 'true')
  // The favourite copy takes the builtin's place, so the exercise is listed once.
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(1)
  await expect.poll(() => app.readExercises()).toMatchObject([{ namePl: name, copiedFromId: 'combo-jab-cross', favorite: true, archivedAt: null }])
  await accessible(page); await capture(page, info, 'favorites-and-filters')
  await favorites.getByRole('button', { name: `Usuń z ulubionych: ${name}`, exact: true }).click()
  await expect(favorites).toHaveCount(0)
  await expect(page.getByRole('button', { name: `Dodaj do ulubionych: ${name}`, exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => app.readExercises()).toMatchObject([{ copiedFromId: 'combo-jab-cross', favorite: false }])
  await page.getByRole('button', { name: `Dodaj do ulubionych: ${name}`, exact: true }).click()
  await expect(favorites.getByRole('button', { name: `Usuń z ulubionych: ${name}`, exact: true })).toBeVisible()
  // Starring again reuses the existing copy instead of creating a second one.
  await expect.poll(() => app.readExercises()).toMatchObject([{ copiedFromId: 'combo-jab-cross', favorite: true }])
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
  await page.getByRole('button', { name: 'Odrzuć zmiany', exact: true }).click()
  await app.open('/exercises')
  const trigger = exerciseMenu(page, name)
  await trigger.click()
  await expect(menuAction(page, 'Archiwizuj')).toBeEnabled()
  await context.setOffline(true)
  await menuAction(page, 'Archiwizuj').click()
  await expect(page.getByRole('status').filter({ hasText: 'Czeka na wysłanie' })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('Czeka na wysłanie', { exact: true })).toHaveCount(0)
  await page.getByText('Zarchiwizowane', { exact: true }).click()
  await trigger.click()
  await menuAction(page, 'Usuń trwale').click()
  const confirmation = page.getByRole('dialog', { name: 'Potwierdź trwałe usunięcie', exact: true })
  await expect(confirmation).toContainText(name)
  await expect(confirmation.getByRole('button', { name: 'Anuluj', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirmation).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect.poll(() => app.readExercises()).toMatchObject([{ namePl: name, archivedAt: expect.any(String) }])
  await trigger.click()
  await menuAction(page, 'Usuń trwale').click()
  await confirmation.getByRole('button', { name: 'Potwierdź trwałe usunięcie', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect.poll(() => app.readExercises()).toEqual([])
})

test('filters My Exercises by name and discipline and returns menu focus on Escape', async ({ app, page }, info) => {
  await app.open('/exercises')
  const examples = [
    { name: exerciseName, discipline: 'Boks', secondDiscipline: 'K-1' },
    { name: 'Lewy sierp → prawy low kick', discipline: 'Kickboxing' },
    { name: 'Praca nóg w gardzie', discipline: 'MMA stójka', continuous: true },
  ]
  for (const { name, discipline, secondDiscipline, continuous } of examples) {
    await page.getByRole('button', { name: 'Nowe ćwiczenie', exact: true }).click()
    await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill(name)
    if (discipline !== 'Boks') {
      await page.getByRole('checkbox', { name: 'Boks', exact: true }).uncheck()
      await page.getByRole('checkbox', { name: discipline, exact: true }).check()
    }
    if (secondDiscipline) await page.getByRole('checkbox', { name: secondDiscipline, exact: true }).check()
    if (continuous) {
      await page.getByRole('combobox', { name: 'Typ ćwiczenia', exact: true }).selectOption('continuous')
      await page.getByRole('combobox', { name: 'Tryb', exact: true }).selectOption('continuous')
    }
    await page.getByRole('button', { name: 'Zapisz ćwiczenie', exact: true }).click()
    await expect(exerciseMenu(page, name)).toBeVisible()
  }
  await expect.poll(async () => (await app.readExercises()).length).toBe(examples.length)

  const rows = page.getByRole('list', { name: 'Moje ćwiczenia', exact: true }).getByRole('listitem')
  const search = page.getByRole('searchbox', { name: 'Szukaj ćwiczenia', exact: true })
  const filters = page.getByRole('group', { name: 'Filtr dyscypliny', exact: true })
  const discipline = (name: string) => filters.getByRole('radio', { name, exact: true })
  await expect(discipline('Wszystkie')).toBeChecked()
  await expect(rows).toHaveCount(3)
  await expect(rows.filter({ hasText: examples[2].name })).toContainText('5:00')
  await expect(rows.filter({ hasText: exerciseName })).toContainText('3 × 3:00 / 1:00')
  await accessible(page)

  if (process.env.MY_EXERCISES_SCREENSHOTS && info.project.name === 'phone') {
    const phone = page.viewportSize()!
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport)
      await capture(page, info, 'my-exercises-list')
    }
    await page.setViewportSize(phone)
  }

  await search.fill('LEWY SIERP')
  await expect(rows).toHaveCount(2)
  await discipline('MMA stójka').check()
  await expect(page.getByText('Brak wyników. Zmień frazę lub filtry.', { exact: true })).toBeVisible()
  await expect(rows).toHaveCount(0)
  await discipline('Kickboxing').check()
  await expect(discipline('MMA stójka')).not.toBeChecked()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText(examples[1].name)
  await discipline('Boks').check()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText(exerciseName)

  const trigger = exerciseMenu(page, exerciseName)
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(menuAction(page, 'Edytuj')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(menuAction(page, 'Utwórz na podstawie')).toBeFocused()
  await accessible(page)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await trigger.click()
  await menuAction(page, 'Utwórz na podstawie').click()
  await expect(page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true })).toHaveValue(exerciseName)
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()

  await search.fill('nieznane')
  await page.getByRole('button', { name: 'Wyczyść filtry', exact: true }).click()
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  await expect(discipline('Wszystkie')).toBeChecked()
  await expect(rows).toHaveCount(3)
})

test('combines builtin categories with search and context filters on the phone', async ({ app, page }) => {
  await app.open('/workouts/new'); await beginPlan(page, 'Category draft')
  const categories = page.getByRole('group', { name: 'Kategorie ćwiczeń', exact: true })
  const search = page.getByRole('searchbox', { name: 'Szukaj ćwiczenia', exact: true })
  const section = (name: string) => page.getByRole('region', { name, exact: true })
  await expect(page.getByRole('button', { name: 'Filtry ćwiczeń, aktywne: 2', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Prawy low kick', exact: true })).toHaveCount(0)
  await categories.getByRole('button', { name: 'Kombinacje 4-ciosowe', exact: true }).click()
  await expect(categories.getByRole('button', { name: 'Kombinacje 4-ciosowe', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^Kombinacje 2-ciosowe \(/ })).toHaveCount(0)
  await expect(section('Kombinacje 4-ciosowe').getByRole('listitem')).toHaveCount(3)
  await search.fill('LEWY PODBRODKOWY')
  await expect(section('Kombinacje 4-ciosowe').getByRole('listitem')).toHaveCount(1)
  await expect(section('Kombinacje 4-ciosowe')).toContainText('Lewy prosty → prawy prosty → lewy podbródkowy → prawy prosty')
  await search.fill('')
  await section('Kombinacje 4-ciosowe').getByRole('button', { name: 'Lewy prosty → prawy prosty → lewy sierp → prawy prosty', exact: true }).click()
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
  await expect(categories.getByRole('button', { name: 'Kombinacje 4-ciosowe', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await search.fill('Nieistniejaca pozycja')
  await expect(page.getByText('Brak wyników. Zmień frazę lub filtry.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Utwórz „Nieistniejaca pozycja” w Moich', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Wyczyść filtry', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Wyczyść filtry', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Filtry ćwiczeń', exact: true })).toBeVisible()
  await expect(categories.getByRole('button', { name: 'Wszystkie', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await search.fill('Prawy low kick')
  await expect(page.getByRole('button', { name: 'Prawy low kick', exact: true })).toBeVisible()
  await search.fill('')
  await categories.getByRole('button', { name: 'Siła na czas', exact: true }).click()
  await expect(section('Siła na czas').getByRole('listitem')).toHaveCount(9)
  for (const theme of ['dark', 'light'] as const) { await app.setTheme(theme); await accessible(page) }
  await page.getByRole('button', { name: 'Filtry ćwiczeń', exact: true }).click()
  await accessible(page)
  await page.getByRole('dialog', { name: 'Filtry biblioteki', exact: true }).getByRole('button', { name: 'Moje', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Filtry ćwiczeń, aktywne: 1', exact: true })).toBeFocused()
  await expect(page.getByText('Brak wyników. Zmień frazę lub filtry.', { exact: true })).toBeVisible()
})

for (const entry of [
  { id: 'continuous_pushups', name: 'Pompki na czas', type: 'continuous', mode: 'continuous' },
  { id: 'drill_footwork_forward_backward', name: 'Krok w przód → krok w tył', type: 'drill', mode: 'rounds' },
  { id: 'combo_jab_cross_lead_uppercut_cross', name: 'Lewy prosty → prawy prosty → lewy podbródkowy → prawy prosty', type: 'combination', mode: 'rounds' },
] as const) {
  test(`copies new ${entry.type} with approved defaults and reuses it in a plan`, async ({ app, page }) => {
    await app.open('/workouts/new'); await beginPlan(page, 'Approved copy')
    await toggleLibraryFilter(page, 'Technika')
    const search = page.getByRole('searchbox', { name: 'Szukaj ćwiczenia', exact: true })
    await search.fill(entry.name)
    await page.getByRole('button', { name: `Dodaj do ulubionych: ${entry.name}`, exact: true }).click()
    await expect(page.getByRole('button', { name: `Usuń z ulubionych: ${entry.name}`, exact: true })).toHaveAttribute('aria-pressed', 'true')
    const configuration = entry.mode === 'continuous' ? { mode: 'continuous', durationSeconds: 60 }
      : { mode: 'rounds', roundCount: 3, roundDurationSeconds: 180, restBetweenRoundsSeconds: 60 }
    await expect.poll(() => app.readExercises()).toMatchObject([{ namePl: entry.name, type: entry.type,
      copiedFromId: entry.id, defaultConfiguration: configuration, favorite: true,
      disciplines: entry.type === 'continuous' ? ['boxing', 'kickboxing', 'muay_thai', 'k1', 'mma_striking'] : ['boxing'],
      blockTypes: entry.type === 'continuous' ? ['strengthAndConditioning'] : entry.type === 'drill' ? ['technique'] : ['technique', 'pads', 'bag'] }])
    const [personal] = await app.readExercises()
    expect(personal.id).not.toBe(entry.id)
    await search.fill('')
    await toggleLibraryFilter(page, 'Moje')
    await page.getByRole('region', { name: 'Ulubione', exact: true }).getByRole('button', { name: entry.name, exact: true }).click()
    await expect(page.getByRole('radio', { name: entry.mode === 'continuous' ? 'Ciągłe' : 'Rundy', exact: true })).toBeChecked()
    await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()
    await app.savePlan()
    await expect.poll(() => app.readPlans()).toMatchObject([{ blocks: [{ items: [{ combinationId: personal.id,
      exerciseNameSnapshot: entry.name, configuration }] }] }])
  })
}

for (const operation of ['use', 'favorite'] as const) {
  test(`preserves device A edits and archive when offline device B syncs ${operation}`, async ({ app, page, context, browser }) => {
    await app.open('/exercises')
    await page.getByRole('button', { name: 'Nowe ćwiczenie', exact: true }).click()
    await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill('Offline exercise')
    await page.getByRole('button', { name: 'Zapisz ćwiczenie', exact: true }).click()
    await expect(exerciseMenu(page, 'Offline exercise')).toBeEnabled()
    await expect.poll(() => app.readExercises()).toMatchObject([{ namePl: 'Offline exercise' }])
    const authState = await context.storageState({ indexedDB: true })
    // Share only sign-in state: cloning Firestore would duplicate device B's primary lease.
    for (const origin of authState.origins) {
      if ('indexedDB' in origin && Array.isArray(origin.indexedDB)) origin.indexedDB = origin.indexedDB.filter((database: unknown) =>
        typeof database === 'object' && database !== null && 'name' in database && database.name === 'firebaseLocalStorageDb')
    }
    const deviceA = await browser.newContext({ storageState: authState, viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
    try {
      const pageA = await deviceA.newPage()
      await pageA.goto(new URL('/exercises', page.url()).href)
      await expect(exerciseMenu(pageA, 'Offline exercise')).toBeEnabled()
      await app.open('/workouts/new'); await beginPlan(page, 'Offline plan')
      await toggleLibraryFilter(page, 'Moje')
      if (operation === 'use') await page.getByRole('button', { name: 'Offline exercise', exact: true }).click()
      await context.setOffline(true)
      await exerciseMenu(pageA, 'Offline exercise').click()
      await menuAction(pageA, 'Edytuj').click()
      await pageA.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill('Changed by device A')
      await pageA.getByRole('textbox', { name: 'Czas pracy (s)', exact: true }).fill('420')
      await pageA.getByRole('button', { name: 'Zapisz ćwiczenie', exact: true }).click()
      await exerciseMenu(pageA, 'Changed by device A').click()
      await menuAction(pageA, 'Archiwizuj').click()
      await expect.poll(() => app.readExercises()).toMatchObject([{ namePl: 'Changed by device A', archivedAt: expect.any(String) }])
      if (operation === 'use') {
        await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Oś treningu', exact: true })).toBeVisible()
      } else {
        await page.getByRole('button', { name: 'Dodaj do ulubionych: Offline exercise', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Usuń z ulubionych: Offline exercise', exact: true })).toBeEnabled()
      }
      await context.setOffline(false)
      await expect.poll(() => app.readExercises()).toMatchObject([{ namePl: 'Changed by device A', archivedAt: expect.any(String),
        defaultConfiguration: { roundDurationSeconds: 420 }, ...(operation === 'use' ? { lastUsedAt: expect.any(String), favorite: false } : { favorite: true }) }])
    } finally { await deviceA.close() }
  })
}

test('shows the full long exercise name on the Exercise screen', async ({ app, page }) => {
  const longName = 'Jab, prawy prosty, lewy sierpowy na głowę, prawy podbródkowy i kopnięcie okrężne na nogę'
  await app.open('/workouts/new'); await beginPlan(page, 'Long name')
  await page.getByRole('radio', { name: 'Własne ćwiczenie', exact: true }).click()
  await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill(longName)
  await page.getByRole('switch', { name: 'Zapisz w Moich ćwiczeniach', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  const heading = page.getByRole('heading', { level: 2, name: longName, exact: true })
  await expect(heading).toBeVisible()
  await expect(heading).toHaveCSS('-webkit-line-clamp', 'none')
  expect(await heading.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true)
})

test('supports plan-only exercises and creates a new personal exercise from an empty search', async ({ app, page }) => {
  await app.open('/workouts/new'); await beginPlan(page, 'Plan only')
  await page.getByRole('radio', { name: 'Własne ćwiczenie', exact: true }).click()
  await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill('Tylko tutaj')
  await page.getByRole('switch', { name: 'Zapisz w Moich ćwiczeniach', exact: true }).uncheck()
  await expect(page.getByText('Tylko w tym planie', { exact: true })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Typ ćwiczenia', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()
  expect(await app.readExercises()).toEqual([])
  await page.getByRole('button', { name: 'Dodaj ćwiczenie do bloku 1 — Technika', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Szukaj ćwiczenia', exact: true }).fill('Nowe łokcie')
  await page.getByRole('button', { name: 'Utwórz „Nowe łokcie” w Moich', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true })).toHaveValue('Nowe łokcie')
  await expect(page.getByRole('switch', { name: 'Zapisz w Moich ćwiczeniach', exact: true })).toBeChecked()
  await page.getByRole('group', { name: 'Typ ćwiczenia', exact: true }).getByRole('radio', { name: 'Kombinacja', exact: true }).check()
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()
  await app.savePlan()
  await expect.poll(() => app.readExercises()).toMatchObject([{ namePl: 'Nowe łokcie', type: 'combination' }])
  await expect.poll(async () => (await app.readPlans())[0]?.blocks[0]?.items[0]).toMatchObject({ combinationId: null })
})

test('opens a custom continuous exercise in continuous mode instead of the empty block rounds default', async ({ app, page }) => {
  await app.open('/workouts/new'); await beginPlan(page, 'Continuous type')
  await page.getByRole('radio', { name: 'Własne ćwiczenie', exact: true }).click()
  await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill('Skakanka')
  await page.getByRole('group', { name: 'Typ ćwiczenia', exact: true }).getByRole('radio', { name: 'Ćwiczenie ciągłe', exact: true }).check()
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Ciągłe', exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: /^Czas: / })).toHaveText('5:00')
  await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()

  await page.getByRole('button', { name: 'Dodaj ćwiczenie do bloku 1 — Technika', exact: true }).click()
  await page.getByRole('radio', { name: 'Własne ćwiczenie', exact: true }).click()
  await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill('Lewy prosty')
  await page.getByRole('group', { name: 'Typ ćwiczenia', exact: true }).getByRole('radio', { name: 'Zadanie', exact: true }).check()
  await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  // Other types still follow the last exercise in the block (here: continuous).
  await expect(page.getByRole('radio', { name: 'Ciągłe', exact: true })).toBeChecked()
})
