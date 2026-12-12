import type { Locator } from '@playwright/test'
import { block, roundsExercise, workoutPlan } from '../src/test/workoutBuilders'
import { sessionStep, workoutSession } from '../src/test/workoutSessionBuilders'
import { expect, setExerciseValue, test } from './fixtures'

const instant = new Date('2026-11-22T18:00:00Z')
const plan = workoutPlan([block('technique', [{ ...roundsExercise('jab-cross', 2, 60, 30), exerciseNameSnapshot: 'Lewy prosty → prawy prosty' }])])
const sessionName = 'Kickboxing – praca na tarczach i kombinacje bokserskie'
const weekdayLabels = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd']

async function expectWeekdayLabels(labels: Locator) {
  await expect(labels).toHaveText(weekdayLabels)
  for (const label of await labels.all()) await expect(label).toHaveCSS('text-transform', 'none')
}

async function lineCount(element: Locator) {
  return element.evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    return range.getClientRects().length
  })
}

test.use({ viewport: { width: 390, height: 844 } })

for (const theme of ['dark', 'light'] as const) {
  test(`uses consistent weekday labels and keeps the recent duration on one line in ${theme}`, async ({ app, page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.clock.setFixedTime(instant)
    await app.open('/')
    await app.seedSession(workoutSession({
      workoutPlanNameSnapshot: sessionName, workoutDate: '2026-11-21',
      startedAt: '2026-11-21T16:00:00.000Z', completedAt: '2026-11-21T17:30:00.000Z',
      stepResults: Array.from({ length: 3 }, (_, index) => sessionStep({
        playbackStepId: `round-${index + 1}`, roundNumber: index + 1, roundCount: 3,
        plannedDurationSeconds: 1800, performedDurationSeconds: 1800,
      })),
    }))
    const recent = page.getByRole('region', { name: 'Ostatnia sesja', exact: true })
    const title = recent.getByRole('heading', { name: sessionName, exact: true })
    const duration = recent.getByText('90 min', { exact: true })
    await expect(title).toBeVisible()
    await expect(duration).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await lineCount(title)).toBeGreaterThan(1)
    expect(await lineCount(duration)).toBe(1)
    await expectWeekdayLabels(page.getByRole('list', { name: 'Dni tygodnia', exact: true }).locator('.home-week-day > span:first-child'))

    await app.open('/progress')
    await expectWeekdayLabels(page.locator('.progress-week-day > span:first-child'))
    await app.open('/progress/week')
    const days = page.getByRole('list', { name: 'Dni planu tygodnia', exact: true })
    await expectWeekdayLabels(days.locator('li > div:first-child > span:first-child'))

    await app.open('/progress?tab=history')
    const saturday = page.locator('.history-entry-date strong').getByText('So 21', { exact: true })
    await expect(saturday).toHaveCSS('text-transform', 'none')
    await page.getByRole('radio', { name: 'Miesiąc', exact: true }).click()
    await expectWeekdayLabels(page.locator('.history-calendar-weekdays > span'))
  })

  test(`keeps the player palette and uses plain action labels and a chamfered save in ${theme}`, async ({ app, page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await app.open('/workouts')
    await app.seedPlan(plan)
    await app.open(`/workouts/${plan.id}/edit`)
    await page.getByRole('button', { name: /^Dane planu: / }).click()
    await page.getByRole('textbox', { name: 'Główny cel' }).fill('Praca na nogach')
    await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
    const save = page.getByRole('button', { name: 'Zapisz zmiany', exact: true })
    await expect(save).toBeEnabled()
    await expect(save).toHaveCSS('clip-path', /^polygon\(/)
    await page.keyboard.press('Tab')
    await save.focus()
    await expect(save).toBeFocused()
    await expect(save).toHaveCSS('outline-offset', '-6px')
    await page.getByRole('button', { name: 'Dodaj ćwiczenie do bloku 1 — Technika', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Szukaj ćwiczenia', exact: true }).fill('Lewy prosty → prawy prosty')
    await page.getByRole('button', { name: 'Lewy prosty → prawy prosty', exact: true }).click()
    const submit = page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true })
    await expect(submit.locator('svg')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Gotowe', exact: true })).toBeVisible()
    await page.getByRole('radio', { name: 'Ciągłe', exact: true }).click()
    await setExerciseValue(page, 'Czas', '1:00')
    await submit.click()
    await expect(save).toBeEnabled()
    await save.click()
    await expect.poll(async () => (await app.readPlans())[0]?.mainGoal).toBe('Praca na nogach')

    await app.open(`/workouts/${plan.id}`)
    await app.openPlayer()
    await app.freezeClock()
    await app.startWorkout()
    const player = page.locator('.workout-player')
    const ring = player.locator('.arc-progress')
    const counter = player.locator('.player-step-progress')
    await expect(player).toHaveAttribute('data-phase', 'work')
    await expect(player).toHaveCSS('background-color', theme === 'dark' ? 'rgb(84, 8, 21)' : 'rgb(250, 230, 233)')
    await expect(ring).toHaveCSS('stroke', theme === 'dark' ? 'rgb(255, 42, 75)' : 'rgb(193, 18, 47)')
    await expect(counter).toHaveCSS('color', theme === 'dark' ? 'rgb(255, 153, 168)' : 'rgb(128, 10, 28)')
    await page.clock.fastForward(56_000)
    await expect(player).toHaveAttribute('data-phase', 'warning')
    await expect(player).toHaveCSS('background-color', theme === 'dark' ? 'rgb(92, 32, 11)' : 'rgb(252, 238, 230)')
    await expect(ring).toHaveCSS('stroke', theme === 'dark' ? 'rgb(255, 117, 54)' : 'rgb(212, 89, 30)')
    await expect(counter).toHaveCSS('color', theme === 'dark' ? 'rgb(255, 177, 145)' : 'rgb(138, 50, 12)')
    await page.clock.fastForward(154_000)
    await app.expectWorkoutSaved()
    const rate = page.getByRole('button', { name: 'Oceń teraz', exact: true })
    await expect(rate).toBeVisible()
    await expect(rate.locator('svg')).toHaveCount(0)
    await rate.click()
    await expect(page.getByRole('region', { name: 'Jak ciężki był cały trening?', exact: true })).toBeVisible()
  })
}
