import AxeBuilder from '@axe-core/playwright'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Page, TestInfo } from '@playwright/test'
import { test, expect, openProfile, expandProfileSection } from './fixtures'
import { createVerifiedAccount, signIn } from './authEmulator'
import { selectRpe } from './rpeSlider'
import { block, continuousExercise, workoutPlan } from '../src/test/workoutBuilders'
import { sessionStep, workoutSession } from '../src/test/workoutSessionBuilders'
import type { ManualWorkoutSession, QuickTimerWorkoutSession } from '../src/domain/workout-session/workoutSession.types'
import { shiftCalendarDate } from '../src/domain/week-plan/weekCalendar'
import { WELLBEING_QUESTIONS_VERSION } from '../src/domain/wellbeing/wellbeing'
import { wellbeingLabels } from '../src/features/wellbeing/wellbeingLabels'
import { manualWorkoutSession } from '../src/test/manualWorkoutBuilder'

const weekStart = '2026-11-09', instant = '2026-11-10T10:00:00.000Z'
const plan = { ...workoutPlan([block('bag', [continuousExercise('one', 60)], 'bag')]), id: 'weekly-bag', nameSnapshot: 'Worek tygodnia' }
const first = workoutSession({ id: 'first', workoutPlanId: plan.id, workoutDate: weekStart, category: 'bag',
  durationSeconds: 1800.25, workSeconds: 1200, sparringSeconds: 0, stepResults: [sessionStep()] })
const manual: ManualWorkoutSession = { id: 'manual', source: 'manual', status: 'completed', disciplineKey: 'boxing',
  category: 'sparring', workoutDate: '2026-11-15', timezone: 'Europe/Warsaw', durationSeconds: 900, workSeconds: null,
  sparringSeconds: null, completion: null, note: null, rpe: 7, rpeRecordedAt: instant, focusRatings: [],
  sparring: [{ blockId: null, intensity: 'technical', rounds: null }], createdAt: instant, updatedAt: instant }
const { focusRatings: _manualRatings, ...timedFields } = manual
const quick: QuickTimerWorkoutSession = { ...timedFields, id: 'quick', source: 'quickTimer', status: 'partial', category: 'bag',
  workoutDate: '2026-11-11', startedAt: instant, completedAt: instant, durationSeconds: 1200.25, workSeconds: 900,
  sparringSeconds: 0, completion: { completed: 1, planned: 2, unit: 'round' }, stepResults: [sessionStep()], rpe: 0 }
const loadHint = 'Jednostki umowne: minuty treningu × RPE', partialHint = 'Suma obejmuje tylko treningi z RPE.'
const phoneViewports = [{ width: 360, height: 800 }, { width: 390, height: 844 }] as const
const summary = (page: Page) => page.getByRole('region', { name: 'Podsumowanie treningów', exact: true })
// Sparring intensity has its own scenario in sparringIntensity.spec.ts.
const totals = (page: Page) => summary(page).locator(':scope > dl > div')
  .filter({ hasNot: page.locator('dt', { hasText: /^Rundy sparingu$/ }) }).getByRole('definition')
const loadDetails = (page: Page) => summary(page).getByRole('list', { name: 'Szczegóły obciążenia', exact: true }).getByRole('listitem')

async function checkLayout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(({ impact }) => impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])
}

async function checkPhoneLayouts(page: Page, info: TestInfo, onEach?: (viewport: typeof phoneViewports[number]) => Promise<void>) {
  if (info.project.name !== 'phone') { await checkLayout(page); return }
  for (const viewport of phoneViewports) {
    await page.setViewportSize(viewport); await checkLayout(page); await onEach?.(viewport)
  }
  await page.setViewportSize(phoneViewports[0])
}

async function capture(page: Page, info: TestInfo, name: string, viewport: typeof phoneViewports[number] = phoneViewports[0]) {
  if (process.env.CAPTURE_WEEKLY_SUMMARY_SCREENSHOTS !== '1' || info.project.name !== 'phone') return
  const folder = path.join(tmpdir(), 'weekly-training-load')
  await mkdir(folder, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await summary(page).evaluate((element) => element.scrollIntoView({ block: 'start' }))
  const file = path.join(folder, `${name}-${viewport.width}x${viewport.height}.png`)
  await page.screenshot({ path: file })
  await info.attach(name, { path: file, contentType: 'image/png' })
}

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date(instant)) })

test('shows the same load comparison in Progress and the week, with wellbeing gated by consent', { tag: '@weekly-norm' }, async ({ app, page }, info) => {
  await page.clock.setFixedTime(new Date('2026-11-15T12:00:00Z'))
  await app.open('/progress')
  const current = manualWorkoutSession({ id: 'norm-current', workoutDate: weekStart, durationSeconds: 131 * 60, rpe: 1,
    category: 'sparring', parts: ['sparring'], sparring: [{ blockId: null, intensity: 'hard', rounds: 4 }] })
  await app.seedSession(current)
  await app.seedSession({ ...current, id: 'norm-technical', rpe: 0, durationSeconds: 30 * 60,
    sparring: [{ blockId: null, intensity: 'technical', rounds: 8 }] })
  for (const [index, minutes] of [70, 100, 130].entries()) {
    const date = shiftCalendarDate(weekStart, -21 + index * 7)
    await app.seedSession(manualWorkoutSession({ id: date, workoutDate: date, durationSeconds: minutes * 60, rpe: 1 }))
  }
  for (let offset = -28; offset <= 2; offset++) {
    const date = shiftCalendarDate(weekStart, offset)
    await app.seedWellbeing({ date, questionsVersion: WELLBEING_QUESTIONS_VERSION, note: null,
      createdAt: `${date}T09:00:00.000Z`, updatedAt: `${date}T09:00:00.000Z`,
      sleep: offset >= 0 ? 1 : 4, soreness: offset >= 1 ? 2 : 4, energy: 4, stress: 4 })
  }
  const progressLoad = page.getByRole('button', { name: /^Obciążenie treningowe/ })
  await expect(progressLoad).toContainText('↑ Więcej niż zwykle +31%')
  const tile = page.getByRole('region', { name: 'Ten tydzień w liczbach' })
  await expect(tile.getByText('12', { exact: true })).toBeVisible()
  await expect(tile.getByText('w tym 4 twarde', { exact: true })).toBeVisible()

  const norm = page.getByRole('region', { name: 'Na tle Twojej normy', exact: true })
  const weeklyLoad = norm.getByText('Obciążenie', { exact: true }).locator('..')
  const openWeek = async () => {
    await app.open(`/progress/week/${weekStart}`)
    await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
    await expect(weeklyLoad.getByText('↑ Więcej niż zwykle +31%', { exact: true })).toBeVisible()
    await expect(summary(page).getByText('12 · 4 twarde', { exact: true })).toBeVisible()
  }
  const screenshot = async (state: 'bez-zgody' | 'ze-zgoda') => {
    if (info.project.name !== 'phone') return
    await page.setViewportSize(phoneViewports[1])
    for (const theme of ['dark', 'light'] as const) {
      await app.setTheme(theme)
      await checkLayout(page)
      if (process.env.CAPTURE_WEEKLY_NORM_SCREENSHOTS !== '1' || info.repeatEachIndex !== 0) continue
      const folder = path.resolve('docs/screenshots/weekly-norm')
      await mkdir(folder, { recursive: true })
      await page.evaluate(() => document.fonts.ready)
      await summary(page).evaluate((section) => section.scrollIntoView({ block: 'start' }))
      await page.screenshot({ path: path.join(folder, `${state}-${theme}-390x844.png`) })
    }
  }

  await openWeek()
  await expect(norm).toContainText('Zwykle = Twoje 3 poprzednie tygodnie. To opis, nie porada.')
  await expect(norm.getByText(/↓ Gorzej|w Twojej normie/)).toHaveCount(0)
  await screenshot('bez-zgody')

  await app.open('/profile')
  await expandProfileSection(page, wellbeingLabels.title)
  await page.getByRole('link', { name: wellbeingLabels.enable, exact: true }).click()
  await page.getByRole('switch', { name: wellbeingLabels.adult, exact: true }).check()
  await page.getByRole('switch', { name: wellbeingLabels.agree, exact: true }).check()
  await page.getByRole('button', { name: wellbeingLabels.enable, exact: true }).click()
  await expect(page).toHaveURL('/profile')
  await expect.poll(async () => (await app.readProfile())?.wellbeingConsent?.adultConfirmed).toBe(true)

  await openWeek()
  await expect(norm.getByText('↓ Gorzej Sen gorszy niż zwykle w 3 z 7 dni, bolesność w 2 z 7.', { exact: true })).toBeVisible()
  await expect(norm.getByText('= Jak zwykle · Energia i stres w Twojej normie.', { exact: true })).toBeVisible()
  await expect(norm).toContainText('Zwykle = Twoje 3 poprzednie tygodnie i Twoja norma samopoczucia. To opis, nie porada.')
  await screenshot('ze-zgoda')

  await app.seedSession({ ...current, durationSeconds: 100 * 60 })
  await expect(weeklyLoad.getByText('= Jak zwykle', { exact: true })).toBeVisible()
  await app.seedSession({ ...current, durationSeconds: 59 * 60 })
  await expect(weeklyLoad.getByText('↓ Mniej niż zwykle −41%', { exact: true })).toBeVisible()
  await app.open('/progress')
  await expect(progressLoad).toContainText('↓ Mniej niż zwykle −41%')
})

test('summarizes all sources with recorded load, follows live edits and week selection, and retains the collapsed week summary', async ({ app, page }, info) => {
  await app.open('/workouts'); await app.seedPlan(plan)
  await app.seedWeekPlan({ weekStart, items: [{ id: 'goal', kind: 'plan', workoutPlanId: plan.id, planNameSnapshot: plan.nameSnapshot }],
    createdAt: instant, updatedAt: instant, editedAfterWeekEnd: false })
  for (const entry of [first, quick, manual]) await app.seedSession(entry)
  await app.open(`/progress/week/${weekStart}`)
  await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
  const section = summary(page)
  await expect(section.getByText('Treningi: 3', { exact: true })).toBeVisible()
  await expect(section.getByText('Ukończone: 2 · Częściowe: 1', { exact: true })).toBeVisible()
  await expect(totals(page)).toHaveText(['66 min', 'Z odpoczynkami, bez pauz.', '35 min', 'Dane w 2 z 3 treningów', '0 s', 'Dane w 2 z 3 treningów', '105 j.u.', loadHint, 'RPE w 2 z 3 treningów', partialHint, '36 min'])
  await expect(section.getByText('Zarejestrowane obciążenie', { exact: true })).toBeVisible()
  await expect(section.getByText('Czas treningów z RPE', { exact: true })).toBeVisible()
  await expect(section.getByText(/RPE w/)).toHaveCount(1)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
  await expect(loadDetails(page)).toHaveCount(0)
  await section.getByText('Szczegóły obciążenia', { exact: true }).click()
  await expect(loadDetails(page)).toHaveCount(3)
  await expect(loadDetails(page).nth(0)).toContainText('Trening poza aplikacją · Sparing15 lis')
  await expect(loadDetails(page).nth(0).getByRole('definition')).toHaveText(['15 min', '7', '105 j.u.'])
  await expect(loadDetails(page).nth(1)).toContainText('Szybki stoper · Worek11 lis')
  await expect(loadDetails(page).nth(1).getByRole('definition')).toHaveText(['21 min', '0', '0 j.u.'])
  await expect(loadDetails(page).nth(2)).toContainText(`${first.workoutPlanNameSnapshot}9 lis`)
  await expect(loadDetails(page).nth(2).getByRole('definition')).toHaveText(['31 min', 'Brak RPE', 'Brak obciążenia'])
  for (const theme of ['dark', 'light'] as const) {
    await app.setTheme(theme)
    await checkPhoneLayouts(page, info, async (viewport) => {
      if (viewport.width === (theme === 'dark' ? 360 : 390)) await capture(page, info, `partial-load-${theme}`, viewport)
    })
  }
  await app.seedSession({ ...first, rpe: 0, rpeRecordedAt: instant })
  await expect(section.getByText('RPE w 3 z 3 treningów', { exact: true })).toBeVisible()
  await expect(section.getByText('Obciążenie tygodnia', { exact: true })).toBeVisible()
  await expect(totals(page)).toHaveText(['66 min', 'Z odpoczynkami, bez pauz.', '35 min', 'Dane w 2 z 3 treningów', '0 s', 'Dane w 2 z 3 treningów', '105 j.u.', loadHint, 'RPE w 3 z 3 treningów', '66 min'])
  await expect(loadDetails(page).nth(2).getByRole('definition')).toHaveText(['31 min', '0', '0 j.u.'])
  await app.seedSession({ ...first, rpe: 6, rpeRecordedAt: instant })
  await expect(loadDetails(page).nth(2).getByRole('definition')).toHaveText(['31 min', '6', '180 j.u.'])
  await expect(totals(page).nth(6)).toHaveText('285 j.u.')
  await app.seedSession({ ...first, durationSeconds: 2400.25, rpe: 6, rpeRecordedAt: instant })
  await expect(loadDetails(page).nth(2).getByRole('definition')).toHaveText(['41 min', '6', '240 j.u.'])
  await expect(totals(page)).toHaveText(['76 min', 'Z odpoczynkami, bez pauz.', '35 min', 'Dane w 2 z 3 treningów', '0 s', 'Dane w 2 z 3 treningów', '345 j.u.', loadHint, 'RPE w 3 z 3 treningów', '76 min'])
  await expect(section).toBeVisible()
  await app.removeWorkoutDocument('workoutSessions', quick.id)
  await expect(section.getByText('Treningi: 2', { exact: true })).toBeVisible()
  await expect(totals(page)).toHaveText(['56 min', 'Z odpoczynkami, bez pauz.', '20 min', 'Dane w 1 z 2 treningów', '0 s', 'Dane w 1 z 2 treningów', '345 j.u.', loadHint, 'RPE w 2 z 2 treningów', '56 min'])
  await expect(loadDetails(page)).toHaveCount(2)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '1')
  await expect(section.getByText('Treningi: 2', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Następny tydzień', exact: true }).click()
  await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
  await expect(section.getByText('Brak treningów w tym tygodniu', { exact: true })).toBeVisible()
  await expect(section.getByText('Treningi: 0', { exact: true })).toBeVisible()
  await expect(totals(page)).toHaveText(['0 s', 'Z odpoczynkami, bez pauz.', '0 s', '0 s', '0 j.u.', loadHint, '0 s'])
  await expect(section.getByText(/RPE w|Dane w|Brak danych|Suma obejmuje/)).toHaveCount(0)
  await expect(section.getByText('Szczegóły obciążenia', { exact: true })).toHaveCount(0)
  await checkPhoneLayouts(page, info); await capture(page, info, 'empty-week')
  await page.getByRole('link', { name: 'Poprzedni tydzień', exact: true }).click()
  await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
  await expect(section.getByText('RPE w 2 z 2 treningów', { exact: true })).toBeVisible()
  await expect(totals(page).nth(6)).toHaveText('345 j.u.')
})

test('distinguishes unknown time and RPE from zero, retries corrupt sessions and ignores a broken goal', async ({ app, page }, info) => {
  await app.open('/workouts')
  await app.seedSession({ ...manual, rpe: 0 })
  await app.open(`/progress/week/${weekStart}`)
  await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
  const section = summary(page)
  await expect(section.getByText('Zarejestrowany czas pracy', { exact: true })).toBeVisible()
  await expect(section.getByText('Obciążenie tygodnia', { exact: true })).toBeVisible()
  await expect(totals(page)).toHaveText(['15 min', 'Z odpoczynkami, bez pauz.', 'Brak danych', 'Dane w 0 z 1 treningu',
    'Brak danych', 'Dane w 0 z 1 treningu', '0 j.u.', loadHint, 'RPE w 1 z 1 treningu', '15 min'])
  await expect(section.getByText('0 j.u.', { exact: true }).filter({ visible: true })).toHaveCount(1)
  await checkPhoneLayouts(page, info); await capture(page, info, 'unknown-rpe')
  await app.seedSession({ ...first, workSeconds: 0, sparringSeconds: 0 })
  await expect(totals(page)).toHaveText(['46 min', 'Z odpoczynkami, bez pauz.', '0 s', 'Dane w 1 z 2 treningów',
    '0 s', 'Dane w 1 z 2 treningów', '0 j.u.', loadHint, 'RPE w 1 z 2 treningów', partialHint, '15 min'])
  await app.seedInvalidWeekPlan(weekStart)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(section.getByText('Treningi: 2', { exact: true })).toBeVisible()
  await app.seedSession({ ...first, id: 'bad', note: 'n'.repeat(1001) })
  await expect(section).toContainText('Historia treningów jest niepełna')
  await expect(section.getByRole('definition')).toHaveCount(0)
  await expect(section.getByText(/Treningi:|RPE w|Brak treningów|j\.u\.|Szczegóły obciążenia/)).toHaveCount(0)
  await section.getByRole('button', { name: 'Ponów odczyt podsumowania', exact: true }).click()
  await expect(section).toContainText('Historia treningów jest niepełna')
  await app.removeWorkoutDocument('workoutSessions', 'bad')
  await expect(section.getByText('Treningi: 2', { exact: true })).toBeVisible()
})

test('updates RPE and load locally offline, confirms after reconnect, and clears totals for the next account', async ({ app, page, context }) => {
  await app.open('/workouts'); await app.seedSession(first)
  await app.open(`/workout-sessions/${first.id}/feedback`)
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja' }).filter({ visible: true })
  // Service workers are blocked in E2E; load lazy routes online in this document first.
  await nav.getByRole('link', { name: 'Postęp', exact: true }).click()
  await page.getByRole('link', { name: 'Plan tygodnia ›', exact: true }).click()
  await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
  await expect(summary(page).getByText('RPE w 0 z 1 treningu', { exact: true })).toBeVisible()
  await expect(totals(page).nth(4)).toHaveText('Brak danych')
  await page.goBack(); await page.goBack()
  await page.getByRole('button', { name: 'Oceń teraz', exact: true }).click()
  await selectRpe(page, 0)
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Zapisz RPE 0', exact: true }).click()
  await expect(page.getByText('Zapisano RPE 0', { exact: true })).toBeVisible()
  await nav.getByRole('link', { name: 'Postęp', exact: true }).click()
  await page.getByRole('link', { name: 'Plan tygodnia ›', exact: true }).click()
  await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
  const section = summary(page)
  await expect(section.getByText('RPE w 1 z 1 treningu', { exact: true })).toBeVisible()
  await expect(section.getByText('Obciążenie tygodnia', { exact: true })).toBeVisible()
  await expect(totals(page).nth(4)).toHaveText('0 j.u.')
  await expect(totals(page).last()).toHaveText('31 min')
  await expect(section.getByRole('status')).toHaveText('Czeka na wysłanie')
  expect((await app.readSessions())[0].rpe).toBeNull()
  await context.setOffline(false)
  await expect.poll(async () => (await app.readSessions())[0]?.rpe).toBe(0)
  await expect(section.getByText('Czeka na wysłanie', { exact: true })).toHaveCount(0)
  await expect(totals(page).nth(4)).toHaveText('0 j.u.')
  await openProfile(page)
  await page.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Zaloguj się', exact: true })).toBeVisible()
  const second = await createVerifiedAccount(page.request)
  await signIn(page, second)
  // Keep the new account's Firestore connection alive. Progress renders the
  // week link only once the sessions snapshot is ready.
  await nav.getByRole('link', { name: 'Postęp', exact: true }).click()
  const weekLink = page.getByRole('link', { name: 'Plan tygodnia ›', exact: true })
  await expect(weekLink).toHaveAttribute('href', `/progress/week/${weekStart}`)
  await weekLink.click()
  await page.getByRole('button', { name: /^Podsumowanie tygodnia/ }).click()
  await expect(section.getByText('Treningi: 0', { exact: true })).toBeVisible()
  await expect(section.getByText('RPE w 1 z 1 treningu', { exact: true })).toHaveCount(0)
  await expect(totals(page).nth(4)).toHaveText('0 j.u.')
  await expect(section.getByText('Szczegóły obciążenia', { exact: true })).toHaveCount(0)
})
