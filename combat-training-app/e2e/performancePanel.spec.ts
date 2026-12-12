import packageInfo from '../package.json' with { type: 'json' }
import { selectRpe } from './rpeSlider'
import { test, expect } from './fixtures'

// Offline navigation to Progress uses the PWA precache.
test.use({ serviceWorkers: 'allow' })

test('opt-in panel measures a real offline manual entry and stays absent without the flag', async ({ app, page, context }, info) => {
  const downloaded: string[] = []
  page.on('request', (request) => downloaded.push(request.url()))
  await app.open('/progress?tab=history')
  const panel = page.getByRole('group', { name: 'Panel pomiarów wydajności', exact: true })
  await expect(panel).toHaveCount(0)
  expect(downloaded.some((url) => /performance-panel|web-vitals/.test(url))).toBe(false)

  await app.open('/workout-sessions/new?perf=1')
  await expect(panel).toBeVisible()
  await expect(panel.getByLabel('Wyniki pomiarów', { exact: true })).toContainText(`Firebase ${packageInfo.dependencies.firebase}`)
  // Session storage keeps the flag through navigation and reloads.
  await app.open('/workout-sessions/new')
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: 'Symuluj brak sieci', exact: true }).click()
  await expect(panel.getByRole('status')).toContainText('Sieć Firestore wyłączona')
  await panel.locator('summary').click()

  const form = page.getByRole('form', { name: 'Trening spoza aplikacji', exact: true })
  await form.getByRole('radio', { name: 'Boks', exact: true }).check()
  await form.getByRole('group', { name: 'Co było na treningu?', exact: true }).getByRole('checkbox', { name: /^Worek/ }).check()
  await form.getByRole('button', { name: '90 min', exact: true }).click()
  await selectRpe(form, 7)
  await context.setOffline(true)
  await form.getByRole('button', { name: 'Zapisz trening', exact: true }).click()
  await expect(page).toHaveURL(/\/progress\?tab=history$/)
  const history = page.getByRole('region', { name: 'Historia treningów', exact: true })
  const entry = history.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Trening poza aplikacją · Worek', exact: true }),
  })
  const pending = entry.getByText('Czeka na wysłanie', { exact: true })
  await expect(pending).toBeVisible()
  await panel.locator('summary').click()
  const results = panel.getByLabel('Wyniki pomiarów', { exact: true })
  await expect(results).toContainText(/T_lokalny: \d+\.\d+ ms/)
  await expect(results).toContainText('T_sync: oczekiwanie na powrót sieci / potwierdzenie')
  if (process.env.CAPTURE_SCREENSHOTS === '1' && info.repeatEachIndex === 0) await page.screenshot({ path: 'perf-results/performance-panel-phone.png' })
  await expect.poll(() => app.readSessions()).toEqual([])
  await context.setOffline(false)
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true)
  await panel.getByRole('button', { name: 'Przywróć sieć Firestore', exact: true }).click()
  await expect(panel.getByRole('status')).toHaveText('Sieć Firestore włączona.')
  await expect.poll(() => app.readSessions()).toMatchObject([{ source: 'manual', parts: ['bag'], durationSeconds: 5400, rpe: 7 }])
  await expect(pending).toBeHidden()
  await expect(results).toContainText(/T_sync: \d+\.\d+ ms/)
  await app.open('/progress?tab=history&perf=0')
  await expect(panel).toHaveCount(0)
})
