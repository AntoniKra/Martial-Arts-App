import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures'
import { loginOpener } from './authEmulator'
import { authLabels as labels } from '../src/features/auth/authLabels'

test('auth panel opens on mobile and restores focus after Escape, close and backdrop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login')
  const opener = loginOpener(page)
  const panel = page.getByRole('dialog', { name: labels.login })
  const close = panel.getByRole('button', { name: labels.closePanel })
  const submit = panel.getByRole('button', { name: labels.login, exact: true })
  await expect(opener).toBeInViewport()
  await expect(panel).toHaveCount(0)
  await opener.click()
  await expect(panel).toHaveAttribute('aria-modal', 'true')
  await expect(panel.getByRole('heading')).toBeFocused()
  await expect(panel).toHaveCSS('animation-name', 'none')
  await page.keyboard.press('Shift+Tab')
  await expect(submit).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(opener).toBeFocused()

  await opener.click()
  await close.click()
  await expect(opener).toBeFocused()
  await opener.click()
  await page.mouse.click(8, 8)
  await expect(panel).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('auth panel opens directly on registration and keeps the opener when switching modes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/register')
  const register = page.getByRole('dialog', { name: labels.register })
  await expect(register).toBeVisible()
  await expect(register).toHaveCSS('animation-name', 'none')
  await expect(register.getByRole('textbox', { name: labels.email })).toHaveAttribute('autocomplete', 'email')
  await expect(register.getByLabel(labels.password, { exact: true })).toHaveAttribute('autocomplete', 'new-password')
  await register.getByRole('link', { name: labels.login }).click()
  await expect(page).toHaveURL('/login')
  const login = page.getByRole('dialog', { name: labels.login })
  await expect(login).toHaveCSS('animation-name', 'none')
  await expect(login.getByLabel(labels.password, { exact: true })).toHaveAttribute('autocomplete', 'current-password')
  await page.keyboard.press('Escape')
  const opener = page.getByRole('button', { name: labels.register, exact: true })
  await expect(opener).toBeFocused()
  await opener.click()
  await expect(register).toHaveCSS('animation-name', 'auth-sheet-in')
})

test('auth panel keeps the focused password above a shortened visual viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/login')
  await loginOpener(page).click()
  const panel = page.getByRole('dialog', { name: labels.login })
  const password = panel.getByLabel(labels.password, { exact: true })
  await password.focus()
  const visibleBottom = await page.evaluate(() => {
    const viewport = window.visualViewport!
    Object.defineProperties(viewport, { height: { value: 320 }, offsetTop: { value: 18 } })
    viewport.dispatchEvent(new Event('resize'))
    return viewport.offsetTop + viewport.height
  })
  await expect(panel).toHaveCSS('max-height', '276px')
  await expect(password).toBeFocused()
  await expect.poll(async () => {
    const box = await password.boundingBox()
    return box ? box.y + box.height : Infinity
  }).toBeLessThanOrEqual(visibleBottom)
  await expect.poll(async () => (await panel.boundingBox())?.y ?? 0).toBeGreaterThanOrEqual(18)
})

for (const theme of ['dark', 'light'] as const) {
  test(`auth welcome scene fits mobile and the desktop form stays visible in ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/login')
    const scene = page.getByRole('region', { name: labels.welcomeTitle })
    // The welcome intro replaced the three-item feature list; it is decoration hidden from screen readers.
    await expect(scene.locator('.welcome-intro')).toHaveAttribute('aria-hidden', 'true')
    const opener = loginOpener(page)
    await expect(opener).toBeInViewport({ ratio: 1 })
    await expect(scene.getByRole('button', { name: labels.register })).toBeInViewport({ ratio: 1 })
    await page.evaluate(() => document.fonts.ready)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.filter(({ impact }) => impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])

    async function capture(name: string) {
      if (process.env.CAPTURE_SCREENSHOTS !== '1' || info.project.name !== 'phone') return
      const path = info.outputPath(`${name}-${theme}.png`)
      await page.screenshot({ path })
      await info.attach(name, { path, contentType: 'image/png' })
    }

    await capture('390-scena')
    await opener.click()
    const modal = page.getByRole('dialog', { name: labels.login })
    await expect(modal).toBeInViewport({ ratio: 1 })
    await capture('390-panel')

    await page.setViewportSize({ width: 1440, height: 900 })
    const desktop = page.getByRole('region', { name: labels.login })
    await expect(desktop).toBeVisible()
    await expect(modal).toHaveCount(0)
    const [sceneBox, formBox] = await Promise.all([scene.boundingBox(), desktop.boundingBox()])
    expect(sceneBox!.x + sceneBox!.width).toBeLessThanOrEqual(formBox!.x)
    await capture('1440-logowanie')
  })
}
