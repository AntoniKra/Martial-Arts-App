import { mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { workoutSession } from '../src/test/workoutSessionBuilders'
import { expect, selectProfileTab, test } from './fixtures'

const today = '2026-12-12'
const instant = `${today}T09:00:00.000Z`
const adultConsent = { grantedAt: '2026-11-14T09:00:00.000Z', noticeVersion: '2026-11', adultConfirmed: true as const }
const athlete = (page: Page) => page.getByRole('region', { name: 'Dane zawodnika', exact: true })
const wellbeing = (page: Page) => page.getByRole('region', { name: 'Samopoczucie', exact: true })
const wellbeingRow = (page: Page) => page.locator('#profile-wellbeing-consent')
const navigate = (page: Page, name: string) => page.getByRole('navigation', { name: 'Główna nawigacja' })
  .filter({ visible: true }).getByRole('link', { name, exact: true })

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date(instant)) })

test('opens Settings from the quick timer and saves the values shown in the chips', { tag: '@profile-v2' }, async ({ app, page }) => {
  await app.open('/quick-timer')
  await page.getByRole('link', { name: 'Ustawienia treningu w Profilu', exact: true }).click()
  await expect(page).toHaveURL('/profile?tab=ustawienia#profile-training')
  await expect(page.getByRole('radio', { name: 'Ustawienia', exact: true })).toBeChecked()
  const disciplineRow = page.getByRole('button', { name: /^Domyślna dyscyplina/ })
  const disciplines = page.getByRole('radiogroup', { name: 'Domyślna dyscyplina', exact: true })
  const signals = page.getByRole('button', { name: /^Sygnały i przygotowanie/ })
  await expect(disciplines).toBeHidden()
  await expect(disciplineRow).toContainText('Bez domyślnej')
  await expect(signals).toHaveAttribute('aria-expanded', 'false')
  await expect(signals).toContainText(/Przygotowanie · 10 s.*Koniec rundy · 10 s.*Koniec przerwy · 10 s/)

  await disciplineRow.click()
  await expect(disciplines.getByRole('radio')).toHaveText(['Boks', 'Kickboxing', 'Muay Thai', 'K-1', 'MMA stójka', 'Bez domyślnej'])
  await disciplines.getByRole('radio', { name: 'Muay Thai', exact: true }).click()
  await expect(disciplineRow).toContainText('Muay Thai')
  await expect(athlete(page)).toContainText('Muay Thai')
  await app.expectAccountSettings({ defaultDisciplineKey: 'muay_thai' })
  await signals.click()
  await page.getByRole('radiogroup', { name: 'Sygnał przed końcem rundy', exact: true })
    .getByRole('radio', { name: '5 s', exact: true }).click()
  await expect(signals).toContainText('Koniec rundy · 5 s')
  await app.expectAccountSettings({ endWarnings: { roundSeconds: 5 } })
  await page.getByRole('button', { name: 'Odsłuchaj', exact: true }).click()
  await expect(page.getByText('Odsłuch zakończony.', { exact: true })).toBeVisible()

  await selectProfileTab(page, 'Przegląd')
  await expect(page).toHaveURL('/profile')
  await page.goBack()
  await expect(page.getByRole('radio', { name: 'Ustawienia', exact: true })).toBeChecked()
  await expect(disciplineRow).toHaveAttribute('aria-expanded', 'false')
  await expect(disciplineRow).toContainText('Muay Thai')
})

test('opens the existing wellbeing form from Profile even after skipping or saving', { tag: '@profile-v2' }, async ({ app, page }) => {
  await app.open('/profile')
  await expect(wellbeing(page)).toContainText('Zgoda wyłączona')
  await wellbeing(page).getByRole('link', { name: 'Włącz w Ustawieniach', exact: true }).click()
  await expect(wellbeingRow(page)).toBeInViewport()
  await app.seedProfile({ healthDataConsent: null, wellbeingConsent: adultConsent, weightClassLabel: null, createdAt: instant, updatedAt: instant })
  await expect(wellbeingRow(page)).toContainText('Włączone')
  await selectProfileTab(page, 'Przegląd')
  const form = page.getByRole('form', { name: 'Samopoczucie', exact: true })
  await expect(wellbeing(page)).toContainText('Brak dzisiejszego wpisu')
  await wellbeing(page).getByRole('link', { name: 'Przejdź do wpisu na Starcie', exact: true }).click()
  await expect(form).toBeVisible()
  await form.getByRole('button', { name: 'Nie dziś', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('region', { name: 'Jak się dziś czujesz?', exact: true })).toHaveCount(0)
  await navigate(page, 'Profil').click()
  await wellbeing(page).getByRole('link', { name: 'Przejdź do wpisu na Starcie', exact: true }).click()
  await expect(form).toBeVisible()

  await app.seedWellbeing({ date: today, questionsVersion: 1, sleep: 4, energy: 3, soreness: 2, stress: 1,
    note: null, createdAt: instant, updatedAt: instant })
  await navigate(page, 'Profil').click()
  await expect(wellbeing(page)).toContainText('Dzisiejszy wpis zapisany')
  await expect(wellbeing(page).getByRole('definition')).toHaveText(['4/5', '3/5', '2/5', '1/5'])
  await wellbeing(page).getByRole('link', { name: 'Popraw wpis na Starcie', exact: true }).click()
  await expect(form.getByRole('radio', { name: /^4 ·/ })).toBeChecked()
  await form.getByRole('button', { name: 'Anuluj', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('region', { name: 'Jak się dziś czujesz?', exact: true })).toHaveCount(0)
})

test('keeps the wellbeing pending status after local consent removal', { tag: '@profile-v2' }, async ({ app, page }) => {
  await app.open('/profile?tab=ustawienia')
  await app.seedProfile({ healthDataConsent: null, wellbeingConsent: adultConsent, weightClassLabel: null, createdAt: instant, updatedAt: instant })
  const row = wellbeingRow(page)
  await expect(row).toContainText('Włączone')

  const release = Promise.withResolvers<void>()
  await page.route('**/Write/channel**', async (route) => {
    if (route.request().postData()?.includes('wellbeingConsent')) await release.promise
    await route.continue()
  })
  try {
    await row.getByRole('button', { name: 'Wycofaj zgodę', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Wyłączyć Samopoczucie?', exact: true })
    await dialog.getByRole('button', { name: 'Usuń wpisy i wyłącz', exact: true }).click()
    await expect(row).toContainText('Wyłączone')
    await expect(row.getByRole('status', { includeHidden: true })).toHaveText('Czeka na wysłanie')
  } finally { release.resolve() }
  await expect.poll(() => app.readProfile()).toMatchObject({ wellbeingConsent: null })
  await expect(row.getByRole('status')).toHaveCount(0)
})

test('matches the Profile layout in both themes and captures the comparison screens', { tag: '@profile-v2' }, async ({ app, page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await app.open('/profile', `zawodnik-${randomUUID().slice(0, 8)}@example.test`)
  await app.expectAccountSettings({ preparationSeconds: 10 })
  await app.seedAccountSettings({ defaultDisciplineKey: 'muay_thai' })
  await app.seedProfile({ healthDataConsent: adultConsent, wellbeingConsent: adultConsent,
    weightClassLabel: '−75 kg', createdAt: instant, updatedAt: instant })
  await expect(athlete(page)).toContainText('Kat. −75 kg')
  await expect(athlete(page)).toContainText('Muay Thai')
  for (const [date, weightKg] of [
    ['2026-09-24', 77], ['2026-10-02', 76.3], ['2026-10-09', 76.7], ['2026-10-15', 75.6],
    ['2026-10-23', 75.9], ['2026-11-06', 75.3], ['2026-11-14', 75],
  ] as const) {
    await app.seedBodyWeight({ date, weightKg, createdAt: instant, updatedAt: instant })
  }
  const workoutDates = ['2026-10-10', '2026-11-13', '2026-11-15', '2026-11-20', '2026-12-01', today]
  for (const [index, workoutDate] of workoutDates.entries()) {
    await app.seedSession(workoutSession({ id: `profile-v2-${index}`, workoutDate, durationSeconds: index < 2 ? 2700 : 1050 }))
  }
  const stats = page.getByRole('region', { name: 'Statystyki', exact: true })
  await expect(stats).toContainText(/6.*treningów.*2 h 40 min.*4.*w ostatnich 4 tyg\./)
  await expect(page.getByRole('img', { name: 'Trend masy ciała z 12 tygodni' }).locator('circle')).toHaveCount(7)
  const folder = process.env.PROFILE_V2_REPORT_DIR
  for (const [theme, appearance, suffix] of [['dark', 'Ciemny', 'ciemny'], ['light', 'Jasny', 'jasny']] as const) {
    await selectProfileTab(page, 'Ustawienia')
    const mode = page.getByRole('radio', { name: appearance, exact: true })
    await mode.click()
    await expect(mode).toBeChecked()
    await app.expectAccountSettings({ themeMode: theme })
    for (const [tab, file] of [['Przegląd', 'przeglad'], ['Ustawienia', 'ustawienia']] as const) {
      await selectProfileTab(page, tab)
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
      expect((await new AxeBuilder({ page }).analyze()).violations.filter(({ impact }) =>
        impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])
      if (folder && info.project.name === 'phone' && info.repeatEachIndex === 0) {
        await mkdir(folder, { recursive: true })
        await page.evaluate(() => document.fonts.ready)
        const screenshot = path.join(folder, `profil-v2-${file}-${suffix}.png`)
        await page.screenshot({ path: screenshot })
        await info.attach(`${tab} · ${appearance}`, { path: screenshot, contentType: 'image/png' })
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.locator('.profile-screen')).toHaveCSS('width', '672px')
})
