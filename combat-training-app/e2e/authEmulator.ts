import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { authLabels as labels } from '../src/features/auth/authLabels'

const emulator = 'http://127.0.0.1:9099'
const identity = `${emulator}/identitytoolkit.googleapis.com/v1`
export const testPassword = 'E2e-test-only-2026'
export const uniqueEmail = () => `athlete-${randomUUID()}@example.test`

export async function createVerifiedAccount(request: APIRequestContext) {
  const email = uniqueEmail()
  const created = await request.post(`${identity}/accounts:signUp?key=demo-config`, {
    data: { email, password: testPassword, returnSecureToken: true },
  })
  expect(created.ok()).toBe(true)
  const { localId } = await created.json() as { localId: string }
  await verifyAccountEmail(request, localId)
  return { email, password: testPassword, uid: localId }
}

export async function verifyAccountEmail(request: APIRequestContext, uid: string) {
  const verified = await request.post(`${identity}/projects/demo-combat-training/accounts:update`, {
    headers: { Authorization: 'Bearer owner' },
    data: { localId: uid, emailVerified: true },
  })
  expect(verified.ok()).toBe(true)
}

export function loginOpener(page: Page) {
  return page.getByRole('button', { name: labels.login, exact: true })
    .and(page.locator('[aria-haspopup="dialog"]:not([inert] *)'))
}

export function authPanel(page: Page, title: string) {
  const options = { name: title, exact: true }
  return page.getByRole('dialog', options).or(page.getByRole('region', options))
}

export function expectLoginScreen(page: Page) {
  return expect(authPanel(page, labels.login).or(loginOpener(page))).toBeVisible()
}

export async function openLoginPanel(page: Page) {
  const panel = authPanel(page, labels.login)
  await expectLoginScreen(page)
  if (!await panel.isVisible()) await loginOpener(page).click()
  await expect(panel).toBeVisible()
  return panel
}

export async function signIn(page: Page, account: { email: string; password: string }) {
  const panel = await openLoginPanel(page)
  await panel.getByRole('textbox', { name: labels.email, exact: true }).fill(account.email)
  await panel.getByLabel(labels.password, { exact: true }).fill(account.password)
  await panel.getByRole('button', { name: labels.login, exact: true }).click()
}

export async function accountsWithEmail(request: APIRequestContext, email: string) {
  const response = await request.post(`${identity}/projects/demo-combat-training/accounts:lookup`, {
    headers: { Authorization: 'Bearer owner' },
    data: { email: [email] },
  })
  expect(response.ok()).toBe(true)
  const { users = [] } = await response.json() as { users?: { localId: string; providerUserInfo?: { providerId: string }[] }[] }
  return users.map((user) => ({ uid: user.localId, providers: (user.providerUserInfo ?? []).map((info) => info.providerId).sort() }))
}

/** Completes the emulator's fake Google sign-in page with a new Google identity for the address. */
export async function signInWithFakeGoogle(page: Page, email: string) {
  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:9099\/emulator\/auth\/handler/)
  // The emulator page renders its button before its script attaches the click handler.
  await expect(async () => {
    await page.locator('#add-account-button').click()
    await expect(page.locator('#email-input')).toBeVisible({ timeout: 1000 })
  }).toPass()
  await page.locator('#email-input').fill(email)
  await page.locator('#sign-in').click()
}

export async function verificationLink(request: APIRequestContext, email: string) {
  const response = await request.get(`${emulator}/emulator/v1/projects/demo-combat-training/oobCodes`)
  expect(response.ok()).toBe(true)
  const { oobCodes } = await response.json() as { oobCodes: { email: string; requestType: string; oobLink: string }[] }
  const code = oobCodes.findLast((item) => item.email === email && item.requestType === 'VERIFY_EMAIL')
  if (!code || !code.oobLink.startsWith(`${emulator}/`)) throw new Error('Missing local verification link')
  return code.oobLink
}

/** The one-time code of the latest emulator email of this type, as our /auth/action page receives it. */
export async function emailActionCode(request: APIRequestContext, email: string, requestType: 'VERIFY_EMAIL' | 'PASSWORD_RESET') {
  const response = await request.get(`${emulator}/emulator/v1/projects/demo-combat-training/oobCodes`)
  expect(response.ok()).toBe(true)
  const { oobCodes } = await response.json() as { oobCodes: { email: string; requestType: string; oobCode: string }[] }
  const code = oobCodes.findLast((item) => item.email === email && item.requestType === requestType)
  if (!code) throw new Error(`Missing ${requestType} code`)
  return code.oobCode
}

/** Creates an account whose address is not verified yet and makes the emulator send its verification email. */
export async function createUnverifiedAccount(request: APIRequestContext) {
  const email = uniqueEmail()
  const created = await request.post(`${identity}/accounts:signUp?key=demo-config`, {
    data: { email, password: testPassword, returnSecureToken: true },
  })
  expect(created.ok()).toBe(true)
  const { idToken } = await created.json() as { idToken: string }
  const sent = await request.post(`${identity}/accounts:sendOobCode?key=demo-config`, { data: { requestType: 'VERIFY_EMAIL', idToken } })
  expect(sent.ok()).toBe(true)
  return { email, password: testPassword }
}

export async function sendPasswordResetEmail(request: APIRequestContext, email: string) {
  const sent = await request.post(`${identity}/accounts:sendOobCode?key=demo-config`, { data: { requestType: 'PASSWORD_RESET', email } })
  expect(sent.ok()).toBe(true)
}
