import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures'
import {
  authPanel, createUnverifiedAccount, createVerifiedAccount, emailActionCode, sendPasswordResetEmail, testPassword, uniqueEmail,
} from './authEmulator'
import { authLabels } from '../src/features/auth/authLabels'
import { emailActionLabels as labels } from '../src/features/auth/email-action/emailActionLabels'

const heading = (title: string) => ({ name: title, level: 1, exact: true }) as const

test('confirms the address from the email link in the signed-in browser and opens the app', async ({ page, request }) => {
  const email = uniqueEmail()
  await page.goto('/register')
  await page.getByLabel(authLabels.email, { exact: true }).fill(email)
  await page.getByLabel(authLabels.password, { exact: true }).fill(testPassword)
  await authPanel(page, authLabels.register).getByRole('button', { name: authLabels.register, exact: true }).click()
  await expect(page).toHaveURL('/verify-email')
  const panel = authPanel(page, authLabels.verifyTitle)
  await expect(panel.getByText(authLabels.verifyWaiting, { exact: true })).toBeVisible()
  await expect(panel.getByText(email, { exact: true })).toBeVisible()
  // example.test is no known webmail provider, so no shortcut is offered.
  await expect(panel.getByRole('link', { name: /^Otwórz/ })).toHaveCount(0)

  await page.goto(`/auth/action?mode=verifyEmail&oobCode=${await emailActionCode(request, email, 'VERIFY_EMAIL')}&lang=pl`)
  await expect(page.getByRole('heading', heading(labels.screens.verified.title))).toBeFocused()
  await expect(page.getByText(labels.screens.verified.badge, { exact: true })).toBeVisible()
  await expect(page.getByText(email, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: labels.goToApp, exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'Start', exact: true })).toHaveAttribute('aria-current', 'page')
})

test('confirms the address in a browser without the session and reports the used link afterwards', async ({ page, request }) => {
  const account = await createUnverifiedAccount(request)
  const link = `/auth/action?mode=verifyEmail&oobCode=${await emailActionCode(request, account.email, 'VERIFY_EMAIL')}`

  await page.goto(link)
  await expect(page.getByRole('heading', heading(labels.screens.verified.title))).toBeVisible()
  await expect(page.getByText(labels.screens.verified.elsewhere, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: labels.signIn, exact: true })).toBeVisible()

  await page.goto(link)
  await expect(page.getByRole('heading', heading(labels.screens.expired.title))).toBeVisible()
  await expect(page.getByText(labels.screens.expired.badge, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: labels.signIn, exact: true }).click()
  await expect(authPanel(page, authLabels.login)).toBeVisible()
})

test('sets a new password from the reset link and signs in with it', async ({ page, request }) => {
  const account = await createVerifiedAccount(request)
  await sendPasswordResetEmail(request, account.email)
  await page.goto(`/auth/action?mode=resetPassword&oobCode=${await emailActionCode(request, account.email, 'PASSWORD_RESET')}`)
  await expect(page.getByRole('heading', heading(labels.screens.reset.title))).toBeVisible()
  await expect(page.getByText(account.email, { exact: true })).toBeVisible()

  const password = page.getByLabel(labels.newPassword, { exact: true })
  await password.fill('short')
  await page.getByRole('button', { name: labels.savePassword, exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(authLabels.weakPassword)
  await expect(password).toHaveAttribute('aria-invalid', 'true')

  await password.fill('Nowe-haslo-2026')
  await expect(page.getByText(labels.passwordRuleMet, { exact: false })).toBeVisible()
  await page.getByRole('button', { name: labels.showPasswordLabel, exact: true }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: labels.savePassword, exact: true }).click()
  await expect(page.getByRole('heading', heading(labels.screens.resetDone.title))).toBeVisible()

  await page.getByRole('button', { name: labels.signIn, exact: true }).click()
  const login = authPanel(page, authLabels.login)
  await expect(login.getByRole('textbox', { name: authLabels.email, exact: true })).toHaveValue(account.email)
  await login.getByLabel(authLabels.password, { exact: true }).fill('Nowe-haslo-2026')
  await login.getByRole('button', { name: authLabels.login, exact: true }).click()
  await expect(page).toHaveURL('/')
})

test('explains an unusable reset link and a link the app does not handle', async ({ page }) => {
  await page.goto('/auth/action?mode=resetPassword&oobCode=not-a-real-code')
  await expect(page.getByRole('heading', heading(labels.screens.resetExpired.title))).toBeVisible()
  await page.getByRole('button', { name: labels.sendNewLink, exact: true }).click()
  await expect(page).toHaveURL('/forgot-password')

  await page.goto('/auth/action?mode=recoverEmail&oobCode=some-code')
  await expect(page.getByRole('heading', heading(labels.screens.unsupported.title))).toBeVisible()
  await page.getByRole('button', { name: labels.goToLogin, exact: true }).click()
  await expect(page).toHaveURL('/login')
})

for (const theme of ['dark', 'light'] as const) {
  test(`the email link page has no axe violations from moderate in ${theme}`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme: theme })
    const account = await createVerifiedAccount(request)
    await sendPasswordResetEmail(request, account.email)
    await page.goto(`/auth/action?mode=resetPassword&oobCode=${await emailActionCode(request, account.email, 'PASSWORD_RESET')}`)
    await expect(page.getByRole('heading', heading(labels.screens.reset.title))).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await page.evaluate(() => document.fonts.ready)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.filter(({ impact }) => impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])
  })
}
