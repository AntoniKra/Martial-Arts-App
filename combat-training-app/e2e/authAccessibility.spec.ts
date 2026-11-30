import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures'
import { authPanel, openLoginPanel, testPassword, uniqueEmail } from './authEmulator'
import { authLabels as labels } from '../src/features/auth/authLabels'

const titles = {
  login: labels.login,
  register: labels.register,
  'forgot-password': labels.resetTitle,
  'verify-email': labels.verifyTitle,
}

for (const theme of ['dark', 'light'] as const) {
  for (const screen of ['login', 'register', 'forgot-password', 'verify-email'] as const) {
    test(`auth ${screen} has no axe violations from moderate in ${theme}`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: theme })
      await page.goto(screen === 'verify-email' ? '/register' : `/${screen}`)
      if (screen === 'login') await openLoginPanel(page)
      if (screen === 'verify-email') {
        await page.getByLabel('Adres e-mail', { exact: true }).fill(uniqueEmail())
        await page.getByLabel('Hasło', { exact: true }).fill(testPassword)
        await authPanel(page, labels.register).getByRole('button', { name: labels.register, exact: true }).click()
        await expect(page).toHaveURL('/verify-email')
        await expect(page.getByRole('button', { name: 'Potwierdziłem adres', exact: true })).toBeEnabled()
      }
      const name = { name: titles[screen], exact: true }
      const panel = authPanel(page, titles[screen])
      await expect(panel.getByRole('heading', name)).toHaveCount(1)
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await expect(panel).toHaveCSS('color', theme === 'light' ? 'rgb(17, 17, 19)' : 'rgb(244, 244, 241)')
      await page.evaluate(() => document.fonts.ready)
      const { violations } = await new AxeBuilder({ page }).analyze()
      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        const screenshot = testInfo.outputPath(`${screen}-${theme}.png`)
        await page.screenshot({ path: screenshot, fullPage: true })
        await testInfo.attach(`${screen}-${theme}`, { path: screenshot, contentType: 'image/png' })
        await testInfo.attach('axe-violations', { body: JSON.stringify(violations), contentType: 'application/json' })
      }
      expect(violations.filter(({ impact }) => impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])
    })
  }
}
