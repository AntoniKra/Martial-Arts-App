import AxeBuilder from '@axe-core/playwright'
import type { Page, TestInfo } from '@playwright/test'
import { test, expect } from './fixtures'
import { block, continuousExercise, workoutPlan } from '../src/test/workoutBuilders'
import { sessionStep, workoutSession } from '../src/test/workoutSessionBuilders'
import { manualWorkoutSession } from '../src/test/manualWorkoutBuilder'
import { generateScheduledWeek } from '../src/domain/week-plan/scheduledWeek'
import type { WeekActivity } from '../src/domain/week-plan/weekPlan.types'

test.use({ screenshot: 'off', trace: 'off', video: 'off' })
const instant = '2026-11-17T10:00:00Z', weekStart = '2026-11-16'
const plan = { ...workoutPlan([block('bag', [continuousExercise('exercise', 60)], 'bag')]), id: 'bag', nameSnapshot: 'Moj worek' }
const back = (page: Page) => page.getByRole('button', { name: 'Wstecz', exact: true })

async function captureHeader(page: Page, info: TestInfo, name: string) {
  if (process.env.HEADERS_H1C_SCREENSHOTS === '1' && info.project.name === 'phone') {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: info.outputPath(`${name}.png`) })
  }
}
async function expectBackChevron(page: Page) {
  await expect(back(page)).toHaveCSS('width', '44px')
  await expect(back(page)).toHaveCSS('height', '44px')
  await expect(back(page).locator('svg[aria-hidden="true"] path')).toHaveAttribute('d', 'm15 18-6-6 6-6')
}
async function accessible(page: Page) {
  await expect(page.locator('h1')).toHaveCount(1)
  // Colour transitions (motion tokens) must settle before axe samples contrast.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime ?? Infinity))
    .map((animation) => animation.finished.catch(() => undefined))))
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(({ impact }) => impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date(instant)) })

for (const theme of ['dark', 'light'] as const) {
  test(`H1 C: visible main tab titles and contextual or direct back in ${theme}`, async ({ app, page }) => {
    await app.open('/workouts'); await app.seedPlan(plan); await app.setTheme(theme); await app.open('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Start')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-size', '28px')
    await expect(back(page)).toHaveCount(0)
    const nav = page.getByRole('navigation', { name: 'Główna nawigacja', exact: true })
    for (const name of ['Plan', 'Postęp', 'Profil']) {
      await nav.getByRole('link', { name, exact: true }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
      await expect(back(page)).toHaveCount(0)
      await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-size', '28px')
      await accessible(page)
    }
    await app.open('/')
    await page.getByRole('link', { name: 'Stoper', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Szybki stoper')
    await expectBackChevron(page)
    await accessible(page)
    await back(page).click(); await expect(page).toHaveURL('/')
    await app.open('/exercises')
    await expectBackChevron(page)
    await accessible(page)
    await back(page).click(); await expect(page).toHaveURL('/progress/week?tab=plans')
    await page.getByRole('link', { name: 'Postęp', exact: true }).click()
    await page.getByRole('radio', { name: 'Historia', exact: true }).check()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Postęp')
    await accessible(page)
    await expect(back(page)).toHaveCount(0)
    await page.getByRole('radio', { name: 'Wykresy', exact: true }).check()
    await expect(page).toHaveURL('/progress')
  })

  test(`H1 C: compact plan details, form back and discard focus in ${theme}`, async ({ app, page }) => {
    await app.open('/workouts'); await app.setTheme(theme); await app.seedPlan(plan)
    await page.getByRole('link', { name: 'Zobacz plan', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(plan.nameSnapshot)
    await expectBackChevron(page)
    await accessible(page)
    const options = page.getByRole('button', { name: 'Więcej opcji planu', exact: true })
    await expect(options).toHaveCSS('width', '44px')
    await expect(options).toHaveCSS('height', '44px')
    await options.click()
    await expect(page.getByRole('menu', { name: 'Więcej opcji planu', exact: true })).toBeVisible()
    await accessible(page)
    await page.getByRole('menuitem', { name: 'Usuń plan', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Usunąć plan?', exact: true })).toBeVisible()
    await accessible(page)
    await page.keyboard.press('Escape')
    await expect(options).toBeFocused()
    await app.editPlan()
    await expectBackChevron(page)
    await page.getByRole('button', { name: /^Dane planu: / }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dane planu')
    await page.getByRole('textbox', { name: 'Nazwa planu' }).fill('Niezapisana nazwa')
    await accessible(page)
    await back(page).click()
    await expect(page.getByRole('button', { name: /^Dane planu: / })).toBeFocused()
    await accessible(page)
    await back(page).click()
    const dialog = page.getByRole('dialog', { name: 'Odrzucić zmiany?', exact: true })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Wróć do edycji', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(back(page)).toBeFocused()
    await expect(page.getByRole('button', { name: /^Dane planu: / })).toContainText('Niezapisana nazwa')
    await back(page).click()
    await dialog.getByRole('button', { name: 'Odrzuć zmiany', exact: true }).click()
    await expect(page).toHaveURL(`/workouts/${plan.id}`)
  })

  test(`H1 C: exercise form confirms going back without saving in ${theme}`, async ({ app, page }) => {
    await app.open('/exercises'); await app.setTheme(theme)
    await page.getByRole('button', { name: 'Nowe ćwiczenie', exact: true }).click()
    await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill('Niezapisane cwiczenie')
    await accessible(page)
    await back(page).click()
    const dialog = page.getByRole('dialog', { name: 'Odrzucić zmiany?', exact: true })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(back(page)).toBeFocused()
    await back(page).click()
    await dialog.getByRole('button', { name: 'Odrzuć zmiany', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moje ćwiczenia')
    expect(await app.readExercises()).toEqual([])
  })

  test(`E: live header has one exit and centered progress in ${theme}`, async ({ app, page }) => {
    await app.open('/workouts'); await app.setTheme(theme); await app.seedPlan(plan)
    await app.open(`/workouts/${plan.id}`); await app.openPlayer()
    const header = page.getByRole('main').locator('header')
    await expect(header.getByRole('button')).toHaveCount(1)
    await expect(header).toContainText('Etap 1 z 1')
    await expect(header.getByRole('link')).toHaveCount(0)
    await app.startWorkout()
    await accessible(page)
    await header.getByRole('button', { name: 'Zakończ trening', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Zakończyć trening?', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Pauza', exact: true })).toBeVisible()
  })

  test(`Start shows next and every flexible card, then removes completed cards in ${theme}`, async ({ app, page }) => {
    const items: WeekActivity[] = [
      { id: 'club', kind: 'club', day: 3, disciplineKey: 'kickboxing', startTime: '18:00', endTime: '19:30', clubName: null, parts: ['technique'] },
      { id: 'own', kind: 'own', day: null, category: 'bag', workoutPlanId: plan.id, planNameSnapshot: plan.nameSnapshot },
      { id: 'own2', kind: 'own', day: null, category: 'conditioning', workoutPlanId: null, planNameSnapshot: null },
    ]
    await app.open('/workouts'); await app.setTheme(theme); await app.seedPlan(plan)
    await app.seedWeekPlan(generateScheduledWeek(weekStart, { id: 'default', items, createdAt: instant, updatedAt: instant }, new Date(instant)))
    await app.open('/')
    const week = page.getByRole('region', { name: 'Ten tydzień', exact: true })
    await expect(week).toContainText('Ukończone: 0 z 3 jednostek')
    await expect(week).toContainText('Postęp: 0%')
    await expect(week.locator('.home-next-workout')).toContainText('Następny: Kickboxing')
    const next = week.getByRole('link', { name: /czwartek.*Kickboxing/ })
    await expect(next).toContainText('klub · 18:00–19:30')
    const flexible = week.getByRole('region', { name: 'W dowolny dzień tego tygodnia', exact: true })
    await expect(flexible.getByRole('link')).toHaveCount(2)
    await accessible(page)
    await next.click()
    await expect(page).toHaveURL(`/progress/week/${weekStart}?day=2026-11-19#day-2026-11-19`)
    await expect(page.getByRole('listitem', { name: 'Czwartek 2026-11-19', exact: true })).toBeFocused()
    await expect(back(page)).toHaveCount(0)
    await page.getByRole('link', { name: 'Start', exact: true }).click(); await expect(page).toHaveURL('/')
    await flexible.getByRole('link').first().click()
    await expect(page).toHaveURL(`/progress/week/${weekStart}#flexible-workouts`)
    await page.getByRole('link', { name: 'Start', exact: true }).click()
    await app.seedSession(workoutSession({ workoutPlanId: plan.id, workoutDate: '2026-11-17', startedAt: new Date(instant).toISOString(), completedAt: '2026-11-17T10:01:00.000Z', category: 'bag', stepResults: [sessionStep({ blockType: 'bag' })] }))
    await expect(flexible.getByRole('link')).toHaveCount(1)
    await app.seedSession(manualWorkoutSession({ id: 'conditioning', workoutDate: '2026-11-17', category: 'conditioning', parts: ['conditioning'] }))
    await expect(flexible).toHaveCount(0)
    await app.seedSession(manualWorkoutSession({ id: 'club-done', workoutDate: '2026-11-19', disciplineKey: 'kickboxing', category: 'technique', parts: ['technique'] }))
    await expect(week.locator('.home-next-workout')).toHaveCount(0)
  })
}

test('Start omits both sections when this week has no outstanding next or flexible workout', async ({ app, page }) => {
  await app.open('/workouts'); await app.seedPlan(plan)
  await app.open('/')
  const week = page.getByRole('region', { name: 'Ten tydzień', exact: true })
  await expect(week.locator('.home-next-workout')).toHaveCount(0)
  await expect(week.getByRole('region', { name: 'W dowolny dzień tego tygodnia', exact: true })).toHaveCount(0)
  await accessible(page)
})

test('keeps Quick Start in the first 360 by 640 view below the visible Start heading', async ({ app, page }, info) => {
  test.skip(info.project.name !== 'phone', 'Checks the short phone viewport.')
  await page.setViewportSize({ width: 360, height: 640 })
  await app.open('/workouts')
  await app.seedPlan(plan)
  await app.open('/')

  const heading = page.getByRole('heading', { level: 1 })
  const quick = page.getByRole('region', { name: 'Szybki start', exact: true })
  await expect(heading).toHaveText('Start')
  await expect(heading).toHaveCSS('font-size', '28px')
  await expect(heading).toBeInViewport({ ratio: 1 })
  await expect(quick.getByRole('heading', { name: plan.nameSnapshot, exact: true })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(quick).toBeInViewport({ ratio: 1 })
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja', exact: true }).filter({ visible: true })
  const cardBounds = await quick.boundingBox()
  const navBounds = await nav.boundingBox()
  expect(cardBounds!.y + cardBounds!.height).toBeLessThanOrEqual(navBounds!.y)
  await captureHeader(page, info, 'start-360x640')
})

test('uses the H1 A library and H1 C exercise step without changing discard and focus', async ({ app, page }, info) => {
  await app.open('/workouts/new')
  await page.getByRole('radio', { name: 'Boks', exact: true }).check()
  await back(page).click()
  await page.getByRole('group', { name: 'Pierwszy blok', exact: true }).getByRole('button', { name: 'Technika', exact: true }).click()
  await page.getByRole('button', { name: 'Dodaj ćwiczenie do bloku 1 — Technika', exact: true }).click()

  const header = page.locator('header.screen-header')
  const title = header.getByRole('heading', { level: 1 })
  const eyebrow = header.getByText('Boks · Technika', { exact: true })
  await expect(title).toHaveText('Dodaj ćwiczenie')
  await expect(eyebrow).toBeVisible()
  const [titleBox, eyebrowBox] = await Promise.all([title.boundingBox(), eyebrow.boundingBox()])
  expect(eyebrowBox!.y + eyebrowBox!.height).toBeLessThan(titleBox!.y)
  await expectBackChevron(page)
  await captureHeader(page, info, 'exercise-library')

  await page.getByRole('button', { name: 'Lewy prosty → prawy prosty', exact: true }).click()
  await expect(title).toHaveText('Ćwiczenie')
  await expect(header).toHaveCSS('border-bottom-width', '1px')
  await expect(header.getByRole('button', { name: 'Gotowe', exact: true })).toBeEnabled()
  await expectBackChevron(page)
  await captureHeader(page, info, 'exercise-configuration')
  await page.getByRole('button', { name: 'Zmniejsz liczbę rund o 1', exact: true }).click()
  await back(page).click()
  const dialog = page.getByRole('dialog', { name: 'Odrzucić zmiany?', exact: true })
  await expect(dialog.getByRole('button', { name: 'Wróć do edycji', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(back(page)).toBeFocused()
  await back(page).click()
  await dialog.getByRole('button', { name: 'Odrzuć zmiany', exact: true }).click()
  await expect(title).toHaveText('Dodaj ćwiczenie')
})

test('wraps the long plan title and keeps a compact header action clear at 200% text size', async ({ app, page }, info) => {
  test.skip(info.project.name !== 'phone', 'Checks reflow at 360px.')
  const longPlan = { ...plan, nameSnapshot: 'Garda i wyjście po kombinacji z powrotem do pozycji wyjściowej' }
  await app.open('/workouts')
  await app.seedPlan(longPlan)
  await app.open(`/workouts/${plan.id}`)
  const header = page.locator('header.screen-header')
  const title = header.getByRole('heading', { level: 1 })
  await expect(title).toHaveText(longPlan.nameSnapshot)

  for (const size of ['100%', '200%']) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = value }, size)
    await expect(title).toHaveCSS('font-size', size === '200%' ? '32px' : '16px')
    expect(await title.evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return range.getClientRects().length
    })).toBeGreaterThan(1)
    const [headerBox, titleBox, backBox] = await Promise.all([header.boundingBox(), title.boundingBox(), back(page).boundingBox()])
    expect(backBox!.x + backBox!.width).toBeLessThan(titleBox!.x)
    expect(titleBox!.x + titleBox!.width).toBeLessThanOrEqual(headerBox!.x + headerBox!.width)
    await captureHeader(page, info, `plan-details-${size.replace('%', '')}`)
  }

  await app.editPlan()
  await expect(title).toHaveText('Edycja planu')
  await expect(title).toHaveCSS('font-size', '32px')
  const preview = header.getByRole('button', { name: 'Podgląd', exact: true })
  await expect(preview).toBeEnabled()
  await header.evaluate((element) => element.scrollIntoView({ block: 'start' }))
  await captureHeader(page, info, 'edit-plan-200')
  const [titleBox, actionBox] = await Promise.all([title.boundingBox(), preview.boundingBox()])
  expect(actionBox!.y + actionBox!.height).toBeLessThan(titleBox!.y)
  expect(actionBox!.x).toBeGreaterThan(titleBox!.x)
})
