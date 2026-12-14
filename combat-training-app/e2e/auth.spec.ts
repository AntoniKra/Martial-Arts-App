import { test, expect, openProfile } from './fixtures'
import { authPanel, expectLoginScreen, createVerifiedAccount, signIn, testPassword, uniqueEmail, verificationLink } from './authEmulator'
import { authLabels as labels } from '../src/features/auth/authLabels'

test('shows a retry after session startup stalls and reloads the page', async ({ page }, info) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('allow-auth-startup')) return

    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (name, version) {
      // Leave Firebase's initial IndexedDB request pending until the next page load.
      if (name === 'firebaseLocalStorageDb') return new EventTarget() as IDBOpenDBRequest
      return open.call(this, name, version)
    }
  })
  await page.clock.install()
  await page.goto('/login')
  await expect(page.getByRole('status')).toHaveText('Sprawdzanie sesji…')
  await page.clock.fastForward(15_000)

  await expect(page.getByRole('alert')).toContainText('Nie udało się odczytać sesji.')
  const retry = page.getByRole('button', { name: 'Spróbuj ponownie', exact: true })
  await expect(retry).toBeVisible()
  expect((await retry.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await page.evaluate(() => document.fonts.ready)
  await info.attach(`session-error-${info.project.name}`, { body: await page.screenshot(), contentType: 'image/png' })

  await page.evaluate(() => sessionStorage.setItem('allow-auth-startup', '1'))
  await Promise.all([page.waitForEvent('domcontentloaded'), retry.click()])
  await expectLoginScreen(page)
})

test('opens Start after the first email verification and includes a local continue URL', async ({ page, request, baseURL }) => {
  const email = uniqueEmail()
  await page.goto('/register')
  await page.getByLabel(labels.email, { exact: true }).fill(email)
  await page.getByLabel('Hasło', { exact: true }).fill(testPassword)
  await authPanel(page, labels.register).getByRole('button', { name: labels.register, exact: true }).click()
  await expect(page).toHaveURL('/verify-email')
  await expect(page.getByRole('heading', { name: labels.verifyTitle, exact: true })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Wysłaliśmy wiadomość weryfikacyjną.')
  const link = await verificationLink(request, email)
  expect(new URL(link).searchParams.get('continueUrl')).toBe(`${baseURL}/`)
  expect((await request.get(link)).ok()).toBe(true)
  await page.getByRole('button', { name: 'Potwierdziłem adres', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'Start', exact: true })).toHaveAttribute('aria-current', 'page')
})

test('registers, waits for email verification and opens the app after following the emulator link', async ({ page, request }) => {
  const email = uniqueEmail()
  await page.goto('/register')
  await page.getByLabel(labels.email, { exact: true }).fill(email)
  await page.getByLabel('Hasło', { exact: true }).fill(testPassword)
  await authPanel(page, labels.register).getByRole('button', { name: labels.register, exact: true }).click()
  await expect(page).toHaveURL('/verify-email')
  await expect(page.getByRole('button', { name: /Wyślij ponownie za/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Potwierdziłem adres', exact: true }).click()
  await expect(page.getByText('Adres nie jest jeszcze potwierdzony.', { exact: false })).toBeVisible()
  await page.goto('/workouts')
  await expect(page).toHaveURL('/verify-email')
  expect((await request.get(await verificationLink(request, email))).ok()).toBe(true)
  await page.getByRole('button', { name: 'Potwierdziłem adres', exact: true }).click()
  await expect(page).toHaveURL('/progress/week?tab=plans')
  await expect(page.getByRole('radio', { name: 'Moje plany', exact: true })).toBeChecked()
  // Security rules read the verification from the ID token: the empty list loads instead of a read error.
  await expect(page.getByRole('heading', { name: 'Brak zapisanych planów', exact: true })).toBeVisible()
})

test('uses the same error for an unknown login and an incorrect password', async ({ page, request }) => {
  const account = await createVerifiedAccount(request)
  await page.goto('/login')
  await signIn(page, { email: uniqueEmail(), password: testPassword })
  await expect(page.getByRole('alert')).toHaveText('Nieprawidłowy adres e-mail lub hasło.')
  await signIn(page, { ...account, password: 'Incorrect-test-password' })
  await expect(page.getByRole('alert')).toHaveText('Nieprawidłowy adres e-mail lub hasło.')
  await expect(page).toHaveURL('/login')
})

test('keeps a failed sign-in message on the login screen only', async ({ page }) => {
  await page.goto('/login')
  await signIn(page, { email: uniqueEmail(), password: testPassword })
  await expect(page.getByRole('alert')).toHaveText('Nieprawidłowy adres e-mail lub hasło.')
  await page.getByRole('link', { name: 'Utwórz konto', exact: true }).click()
  await expect(page).toHaveURL('/register')
  await expect(page.getByRole('heading', { name: 'Utwórz konto', exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('link', { name: 'Zaloguj się', exact: true }).click()
  await expect(page).toHaveURL('/login')
  await page.getByRole('link', { name: 'Nie pamiętasz hasła?', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Reset hasła', exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('returns to the protected destination after sign in and signs out', async ({ page, request }) => {
  const account = await createVerifiedAccount(request)
  await page.goto('/workouts?source=auth#plans')
  await expect(page).toHaveURL('/login')
  await signIn(page, account)
  await expect(page).toHaveURL('/progress/week?tab=plans&source=auth#plans')
  await openProfile(page)
  await page.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(page).toHaveURL('/login')
  await page.reload()
  await page.goto('/workouts')
  await expectLoginScreen(page)
})

test('returns the same reset acknowledgement for existing and unknown accounts', async ({ page, request }) => {
  const account = await createVerifiedAccount(request)
  for (const email of [account.email, uniqueEmail()]) {
    await page.goto('/forgot-password')
    await page.getByLabel(labels.email, { exact: true }).fill(email)
    await page.getByRole('button', { name: 'Wyślij link do resetu hasła', exact: true }).click()
    await expect(page.getByRole('heading', { name: labels.resetSentTitle, exact: true })).toBeVisible()
    await expect(page.getByRole('status')).toHaveText(labels.resetSent)
  }
})

test('validates registration fields and enforces an eight character password', async ({ page }) => {
  await page.goto('/register')
  await authPanel(page, labels.register).getByRole('button', { name: labels.register, exact: true }).click()
  await expect(page.getByLabel(labels.email, { exact: true })).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel(labels.email, { exact: true }).fill(uniqueEmail())
  await page.getByLabel('Hasło', { exact: true }).fill('short')
  await authPanel(page, labels.register).getByRole('button', { name: labels.register, exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Hasło musi mieć co najmniej 8 znaków.')
})

test('allows resending verification only after sixty seconds', async ({ page }) => {
  await page.goto('/register')
  await page.getByLabel(labels.email, { exact: true }).fill(uniqueEmail())
  await page.getByLabel('Hasło', { exact: true }).fill(testPassword)
  await authPanel(page, labels.register).getByRole('button', { name: labels.register, exact: true }).click()
  await expect(page.getByRole('button', { name: /Wyślij ponownie za/ })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Potwierdziłem adres', exact: true })).toBeEnabled()
  await page.clock.install()
  await page.clock.fastForward(59_000)
  await expect(page.getByRole('button', { name: /Wyślij ponownie za/ })).toBeDisabled()
  await page.clock.fastForward(1000)
  await page.getByRole('button', { name: 'Wyślij ponownie', exact: true }).click()
  await expect(page.getByRole('button', { name: /Wyślij ponownie za/ })).toBeDisabled()
})

test('session loss in another tab does not interrupt an admitted workout', async ({ app, page, context }) => {
  await app.createPlan('Plan utraty sesji')
  const otherPage = await context.newPage()
  await otherPage.goto('/profile?tab=ustawienia')
  // Load both subscriptions before freezing the clock of Firestore's primary tab.
  await expect(otherPage.getByRole('button', { name: 'Wyloguj', exact: true })).toBeEnabled()
  await app.openPlayer()
  await app.freezeClock()
  await app.startWorkout()
  await otherPage.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(otherPage).toHaveURL('/login')
  await otherPage.close()
  await page.clock.runFor(2_000)
  await expect(page.getByText('Pozostały czas: 58 sekund', { exact: true })).toBeAttached()
  await expect(page.getByRole('button', { name: 'Pauza', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/active$/)
  await page.getByRole('button', { name: 'Pauza', exact: true }).click()
  await expect(page.getByText('WSTRZYMANO', { exact: true })).toBeVisible()
})
