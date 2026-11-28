import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures'
import { testPassword, uniqueEmail } from './authEmulator'

const titles = {
  login: 'Zaloguj się',
  register: 'Utwórz konto',
  'forgot-password': 'Reset hasła',
  'verify-email': 'Potwierdź adres e-mail',
}

for (const theme of ['dark', 'light'] as const) {
  for (const screen of ['login', 'register', 'forgot-password', 'verify-email'] as const) {
    test(`auth ${screen} has no axe violations from moderate in ${theme}`, async ({ page }, testInfo) => {
      await page.goto(screen === 'verify-email' ? '/register' : `/${screen}`)
      if (screen === 'verify-email') {
        await page.getByLabel('Adres e-mail', { exact: true }).fill(uniqueEmail())
        await page.getByLabel('Hasło', { exact: true }).fill(testPassword)
        await page.getByRole('button', { name: 'Utwórz konto', exact: true }).click()
        await expect(page).toHaveURL('/verify-email')
        await expect(page.getByRole('button', { name: 'Potwierdziłem adres', exact: true })).toBeEnabled()
      }
      const main = page.getByRole('main')
      const header = main.locator('header')
      const heading = header.getByRole('heading', { level: 1 })
      await expect(main.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(heading).toHaveText(titles[screen])
      await expect(header.getByText('Combat Training', { exact: true })).toBeVisible()
      await expect(header.getByRole('button', { name: 'Wstecz', exact: true })).toHaveCount(0)
      const toggle = header.getByRole('button', { name: theme === 'light' ? 'Włącz jasny motyw' : 'Włącz ciemny motyw', exact: true })
      if (await toggle.isVisible()) await toggle.click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await expect(page.getByRole('main')).toHaveCSS('color', theme === 'light' ? 'rgb(17, 17, 19)' : 'rgb(244, 244, 241)')
      await page.evaluate(() => document.fonts.ready)
      const [headingBox, toggleBox] = await Promise.all([heading.boundingBox(), header.getByRole('button').boundingBox()])
      expect(headingBox!.x + headingBox!.width).toBeLessThan(toggleBox!.x)
      expect(toggleBox!.width).toBe(44)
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
