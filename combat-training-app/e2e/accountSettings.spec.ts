import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { createVerifiedAccount, signIn } from './authEmulator'
import { readRawAccountCollection, seedRawAccountDocument } from './firestoreEmulator'

const preparation = (page: Page) => page.getByRole('radiogroup', { name: 'Przygotowanie przed startem', exact: true })
const theme = (page: Page) => page.getByRole('radiogroup', { name: 'Motyw', exact: true })
const roundSignal = (page: Page) => page.getByRole('radiogroup', { name: 'Sygnał przed końcem rundy', exact: true })
const instant = '2026-11-08T09:00:00.000Z'

test('migrates the first device and replaces the other device preferences with live account settings', async ({ browser, page }) => {
  const account = await createVerifiedAccount(page.request)
  await page.goto('/profile')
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
    await device.goto('/profile')
    await device.evaluate(() => {
      localStorage.setItem('combat-training.theme', 'dark')
      localStorage.setItem('combat-training.preparationSeconds', '30')
    })
    await device.reload()
    await expect(device.locator('html')).toHaveAttribute('data-theme', 'dark')
    await signIn(device, account)
    await expect(preparation(device).getByRole('radio', { name: '15 s', exact: true })).toBeChecked()
    await expect(roundSignal(device).getByRole('radio', { name: 'Wyłączony', exact: true })).toBeChecked()
    await expect(theme(device).getByRole('radio', { name: 'Jasny', exact: true })).toBeChecked()
    await expect(device.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect.poll(() => device.evaluate(() => localStorage.getItem('combat-training.theme'))).toBe('light')

    await preparation(device).getByRole('radio', { name: '5 s', exact: true }).click()
    await expect(preparation(page).getByRole('radio', { name: '5 s', exact: true })).toBeChecked()
    await expect.poll(readSettings).toMatchObject([{
      themeMode: 'light', preparationSeconds: 5, endWarnings: { roundSeconds: null, restSeconds: 5 },
    }])
  } finally { await second.close() }
})

test('applies offline settings immediately, then uploads them after reconnecting', async ({ app, page, context }) => {
  await app.open('/profile')
  await app.expectAccountSettings({ preparationSeconds: 10 })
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

test('falls back to the device preferences when the account record cannot be read', async ({ page }) => {
  const account = await createVerifiedAccount(page.request)
  await seedRawAccountDocument(page.request, account.uid, 'settings/app', { schemaVersion: 99 })
  await page.goto('/profile')
  await page.evaluate(() => {
    localStorage.setItem('combat-training.theme', 'light')
    localStorage.setItem('combat-training.preparationSeconds', '30')
  })
  await signIn(page, account)
  await expect(preparation(page).getByRole('radio', { name: '30 s', exact: true })).toBeChecked()
  await expect(theme(page).getByRole('radio', { name: 'Jasny', exact: true })).toBeChecked()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect.poll(() => readRawAccountCollection(page.request, account.uid, 'settings')).toEqual([{ schemaVersion: 99 }])
})
