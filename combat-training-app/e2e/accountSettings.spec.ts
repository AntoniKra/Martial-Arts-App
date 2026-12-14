import type { Page } from '@playwright/test'
import { test, expect, expandTrainingSettings } from './fixtures'
import { createVerifiedAccount, signIn } from './authEmulator'
import { readRawAccountCollection, seedRawAccountDocument } from './firestoreEmulator'

const preparation = (page: Page) => page.getByRole('radiogroup', { name: 'Przygotowanie przed startem', exact: true })
const theme = (page: Page) => page.getByRole('radiogroup', { name: 'Motyw', exact: true })
const roundSignal = (page: Page) => page.getByRole('radiogroup', { name: 'Sygnał przed końcem rundy', exact: true })
const instant = '2026-11-08T09:00:00.000Z'

test('migrates the first device and replaces the other device preferences with live account settings', async ({ browser, page }) => {
  const account = await createVerifiedAccount(page.request)
  await page.goto('/profile?tab=ustawienia')
  await page.evaluate(() => {
    localStorage.setItem('combat-training.theme', 'light')
    localStorage.setItem('combat-training.preparationSeconds', '15')
    localStorage.setItem('combat-training.endWarnings', '{"round":"off","rest":"5"}')
  })
  await signIn(page, account)
  const readSettings = () => readRawAccountCollection(page.request, account.uid, 'settings')
  await expect.poll(readSettings).toMatchObject([{
    themeMode: 'light', preparationSeconds: 15, endWarnings: { roundSeconds: null, restSeconds: 5 },
    defaultDisciplineKey: null, schemaVersion: 1,
  }])

  const second = await browser.newContext({
    baseURL: new URL(page.url()).origin, viewport: { width: 360, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  try {
    const device = await second.newPage()
    await device.goto('/profile?tab=ustawienia')
    await device.evaluate(() => {
      localStorage.setItem('combat-training.theme', 'dark')
      localStorage.setItem('combat-training.preparationSeconds', '30')
    })
    await device.reload()
    await expect(device.locator('html')).toHaveAttribute('data-theme', 'dark')
    const listen = Promise.withResolvers<void>()
    await device.route('**/Listen/channel**', async (route) => {
      await listen.promise
      await route.continue().catch(() => { /* The page may close before the stream opens. */ })
    })
    try {
      await signIn(device, account)
      await expect(device.getByRole('heading', { name: 'Profil', exact: true })).toBeVisible()
      await expect(device.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect(theme(device).getByRole('radio', { name: 'Ciemny', exact: true })).toBeChecked()
    } finally { listen.resolve() }
    await expandTrainingSettings(device)
    await expect(preparation(device).getByRole('radio', { name: '15 s', exact: true })).toBeChecked()
    await expect(roundSignal(device).getByRole('radio', { name: 'Wyłączony', exact: true })).toBeChecked()
    await expect(theme(device).getByRole('radio', { name: 'Jasny', exact: true })).toBeChecked()
    await expect(device.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect.poll(() => device.evaluate(() => localStorage.getItem('combat-training.theme'))).toBe('light')

    await preparation(device).getByRole('radio', { name: '5 s', exact: true }).click()
    await expandTrainingSettings(page)
    await expect(preparation(page).getByRole('radio', { name: '5 s', exact: true })).toBeChecked()
    await expect.poll(readSettings).toMatchObject([{
      themeMode: 'light', preparationSeconds: 5, endWarnings: { roundSeconds: null, restSeconds: 5 },
    }])
  } finally { await second.close() }
})

test('applies offline settings immediately, then uploads them after reconnecting', async ({ app, page, context }) => {
  await app.open('/profile')
  await app.expectAccountSettings({ preparationSeconds: 10 })
  await expandTrainingSettings(page)
  await context.setOffline(true)
  await preparation(page).getByRole('radio', { name: '30 s', exact: true }).click()
  await expect(preparation(page).getByRole('radio', { name: '30 s', exact: true })).toBeChecked()
  await expect(page.getByText('Czeka na wysłanie', { exact: true })).toBeVisible()
  await context.setOffline(false)
  await app.expectAccountSettings({ preparationSeconds: 30 })
  await expect(page.getByText('Czeka na wysłanie', { exact: true })).toHaveCount(0)
})

test('uses the account discipline in a new plan, manual log and quick timer', async ({ page }) => {
  const account = await createVerifiedAccount(page.request)
  await seedRawAccountDocument(page.request, account.uid, 'settings/app', {
    schemaVersion: 1, themeMode: 'system', preparationSeconds: 10, defaultDisciplineKey: 'muay_thai',
    endWarnings: { roundSeconds: 10, restSeconds: 10 }, createdAt: instant, updatedAt: instant,
  })
  await page.goto('/workouts/new')
  await signIn(page, account)
  await expect(page.getByRole('radio', { name: 'Muay Thai', exact: true })).toBeChecked()
  await page.goto('/workout-sessions/new')
  await expect(page.getByRole('radio', { name: 'Muay Thai', exact: true })).toBeChecked()
  await page.goto('/quick-timer')
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText('Worek · Muay Thai', { exact: true })).toBeVisible()
})

test('adopts a late quick timer discipline and freezes it when the session starts', async ({ app, page }) => {
  await app.open('/quick-timer')
  await app.expectAccountSettings({ defaultDisciplineKey: null })
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText('Worek · Boks', { exact: true })).toBeVisible()

  await app.seedAccountSettings({ defaultDisciplineKey: 'muay_thai' })
  await expect(page.getByText('Worek · Muay Thai', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Rozpocznij trening', exact: true }).click()
  await expect(page.getByText('PRZYGOTUJ SIĘ', { exact: true })).toBeVisible()

  await app.seedAccountSettings({ defaultDisciplineKey: 'kickboxing', themeMode: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByText('Worek · Muay Thai', { exact: true })).toBeVisible()
})

test('falls back to the device preferences when the account record cannot be read', async ({ page }) => {
  const account = await createVerifiedAccount(page.request)
  await seedRawAccountDocument(page.request, account.uid, 'settings/app', { schemaVersion: 99 })
  await page.goto('/profile?tab=ustawienia')
  await page.evaluate(() => {
    localStorage.setItem('combat-training.theme', 'light')
    localStorage.setItem('combat-training.preparationSeconds', '30')
  })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await signIn(page, account)
  await expandTrainingSettings(page)
  await expect(preparation(page).getByRole('radio', { name: '30 s', exact: true })).toBeChecked()
  await expect(theme(page).getByRole('radio', { name: 'Jasny', exact: true })).toBeChecked()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect.poll(() => readRawAccountCollection(page.request, account.uid, 'settings')).toEqual([{ schemaVersion: 99 }])
})

test('starts and restores a quick timer using device settings while Listen is unanswered', async ({ page }) => {
  const account = await createVerifiedAccount(page.request)
  const listen = Promise.withResolvers<void>()
  await page.route('**/Listen/channel**', async (route) => {
    await listen.promise
    await route.continue().catch(() => { /* A reload can close a held stream. */ })
  })
  try {
    await page.goto('/quick-timer')
    await page.evaluate(() => localStorage.setItem('combat-training.preparationSeconds', '15'))
    await signIn(page, account)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.clock.setFixedTime(new Date(instant))
    await page.getByRole('button', { name: 'Rozpocznij trening', exact: true }).click()
    await expect(page.getByText('Pozostały czas: 15 sekund', { exact: true })).toBeAttached()

    await page.evaluate(() => localStorage.setItem('combat-training.preparationSeconds', '30'))
    await page.reload()
    await expect(page.getByText('Pozostały czas: 15 sekund', { exact: true })).toBeAttached()
    await page.getByRole('button', { name: 'Zacznij teraz', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Pauza', exact: true })).toBeVisible()
  } finally { listen.resolve() }
})
