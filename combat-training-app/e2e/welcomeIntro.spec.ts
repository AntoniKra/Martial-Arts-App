import { test, expect } from './fixtures'
import { authLabels as labels } from '../src/features/auth/authLabels'

const intro = (page: import('@playwright/test').Page) => page.locator('.welcome-intro')
const headerMark = (page: import('@playwright/test').Page) => page.locator('.auth-stage-header .auth-brand-mark')

test('welcome intro shows the final frame at once with reduced motion', async ({ page }) => {
  await page.goto('/login')
  await expect(intro(page)).toHaveAttribute('data-mode', 'static')
  await expect(intro(page)).toHaveAttribute('aria-hidden', 'true')
  await expect(headerMark(page)).toHaveCSS('opacity', '1')
  await expect(page.locator('.wi-ignite')).toHaveCount(0)
})

test('welcome intro plays long once, short on later visits and not again inside the auth screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/login')
  await expect(intro(page)).toHaveAttribute('data-mode', 'long')
  // Text and buttons never wait for the intro.
  await expect(page.getByRole('heading', { level: 1, name: labels.welcomeTitle })).toBeVisible()
  await expect(page.getByRole('button', { name: labels.login, exact: true }).filter({ visible: true }).first()).toBeVisible()
  // The big mark flies into the header and stays there.
  await expect(headerMark(page)).toHaveCSS('opacity', '1')

  await page.reload()
  await expect(intro(page)).toHaveAttribute('data-mode', 'short')
  await expect(headerMark(page)).toHaveCSS('opacity', '1')

  // Moving to registration inside the app is the same visit, so the intro does not replay.
  const toRegister = page.getByRole('button', { name: labels.register, exact: true })
    .or(page.getByRole('link', { name: labels.register, exact: true }))
    .filter({ visible: true }).first()
  await toRegister.click()
  await expect(page).toHaveURL('/register')
  await expect(intro(page)).toHaveAttribute('data-mode', 'static')
})
