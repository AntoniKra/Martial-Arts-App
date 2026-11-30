import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { test, expect, openProfile } from './fixtures'
import { accountsWithEmail, authPanel, createVerifiedAccount, openLoginPanel, signIn, signInWithFakeGoogle, uniqueEmail } from './authEmulator'
import { authLabels as labels } from '../src/features/auth/authLabels'

// A touch-first screen selects the redirect flow, the same one an installed PWA uses.
test.use({ hasTouch: true })

const googleButton = { name: labels.continueWithGoogle, exact: true } as const

for (const theme of ['dark', 'light'] as const) {
  test(`aligns the wide Google button on login and registration in ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme })
    for (const screen of ['login', 'register'] as const) {
      await page.goto(`/${screen}`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      if (screen === 'login') await openLoginPanel(page)
      const panel = authPanel(page, labels[screen])
      const google = panel.getByRole('button', googleButton)
      const submit = panel.getByRole('button', { name: labels[screen], exact: true })
      const logo = google.locator('img')
      const text = google.getByText(labels.continueWithGoogle, { exact: true })
      await expect(logo).toHaveAttribute('src', '/icons/google-g.svg')
      await expect(submit).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const [googleBox, submitBox, logoBox, textBox] = await Promise.all([google, submit, logo, text].map((item) => item.boundingBox()))
      expect(googleBox!.height).toBeGreaterThanOrEqual(44)
      expect(googleBox!.height).toBe(submitBox!.height)
      expect(googleBox!.width).toBe(submitBox!.width)
      expect(logoBox!.x - googleBox!.x).toBeCloseTo(17, 0)
      expect(textBox!.x + textBox!.width / 2).toBeCloseTo(googleBox!.x + googleBox!.width / 2, 0)
      const { fontSize, fontWeight } = await submit.evaluate((button) => {
        const style = getComputedStyle(button)
        return { fontSize: style.fontSize, fontWeight: style.fontWeight }
      })
      await expect(google).toHaveCSS('font-size', fontSize)
      await expect(google).toHaveCSS('font-weight', fontWeight)
      if (process.env.CAPTURE_SCREENSHOTS === '1' && info.project.name === 'phone') {
        const folder = path.resolve('docs/screenshots/issue-93')
        await mkdir(folder, { recursive: true })
        const file = path.join(folder, `${screen}-${theme}-360x800.png`)
        await page.screenshot({ path: file, fullPage: true })
        await info.attach(`${screen}-${theme}`, { path: file, contentType: 'image/png' })
      }
    }
  })
}

test.describe('on a mouse-first screen', () => {
  test.use({ hasTouch: false })

  test('signs in with Google in a popup and keeps the app page', async ({ page, request }) => {
    const email = uniqueEmail()
    await page.goto('/login')
    await openLoginPanel(page)
    const popupOpened = page.waitForEvent('popup')
    await page.getByRole('button', googleButton).click()
    const popup = await popupOpened
    await signInWithFakeGoogle(popup, email)
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('link', { name: 'Profil', exact: true })).toBeVisible()
    expect(await accountsWithEmail(request, email)).toEqual([{ uid: expect.any(String), providers: ['google.com'] }])
  })

  test('shows no error when the user closes the Google popup', async ({ page }) => {
    await page.goto('/login')
    await openLoginPanel(page)
    const popupOpened = page.waitForEvent('popup')
    await page.getByRole('button', googleButton).click()
    await (await popupOpened).close()
    // The SDK polls for a closed popup and waits for a late result before it reports the cancellation.
    await expect(page.getByRole('button', googleButton)).toBeEnabled({ timeout: 15_000 })
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
})

test('registers with Google through a redirect and opens the app without email verification', async ({ page, request }) => {
  const email = uniqueEmail()
  await page.goto('/register')
  await page.getByRole('button', googleButton).click()
  await signInWithFakeGoogle(page, email)
  await expect(page.getByRole('link', { name: 'Profil', exact: true })).toBeVisible()
  await expect(page).toHaveURL('/')
  expect(await accountsWithEmail(request, email)).toEqual([{ uid: expect.any(String), providers: ['google.com'] }])
})

test('Google sign-in with an address registered by password keeps one account and its password', async ({ page, request }) => {
  const account = await createVerifiedAccount(request)
  await page.goto('/login')
  await openLoginPanel(page)
  await page.getByRole('button', googleButton).click()
  await signInWithFakeGoogle(page, account.email)
  await expect(page.getByRole('link', { name: 'Profil', exact: true })).toBeVisible()
  const accounts = await accountsWithEmail(request, account.email)
  expect(accounts).toHaveLength(1)
  expect(accounts[0].uid).toBe(account.uid)
  await openProfile(page)
  await page.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(page).toHaveURL('/login')
  await signIn(page, account)
  await expect(page.getByRole('link', { name: 'Profil', exact: true })).toBeVisible()
})

test('shows the password message when Firebase refuses Google for an address registered by password', async ({ page, request }) => {
  const account = await createVerifiedAccount(request)
  // The emulator always reports the Google address as verified, so it links instead of refusing.
  // Reproduce the production refusal for an unconfirmed Google address at the network boundary.
  await page.route('**/accounts:signInWithIdp**', (route) => route.fulfill({
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ needConfirmation: true, email: account.email, providerId: 'google.com', localId: account.uid }),
  }))
  await page.goto('/login')
  await openLoginPanel(page)
  await page.getByRole('button', googleButton).click()
  await signInWithFakeGoogle(page, account.email)
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('alert')).toHaveText('Konto z tym adresem e-mail używa hasła. Zaloguj się adresem e-mail i hasłem.')
  expect(await accountsWithEmail(request, account.email)).toEqual([{ uid: account.uid, providers: ['password'] }])
})
