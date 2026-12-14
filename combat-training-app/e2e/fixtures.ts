import { test as base, expect, type Page } from '@playwright/test'
import { createVerifiedAccount, signIn } from './authEmulator'
import { seedPlan, readSessions, seedFocusSkill, readFocusSkills, seedSession, readPlans } from './firestoreEmulator'
import type { WorkoutPlan } from '../src/domain/workout/workout.types'
import type { FocusSkill } from '../src/domain/focus-skill/focusSkill.types'
import type { WorkoutSession } from '../src/domain/workout-session/workoutSession.types'
import type { WeekPlan } from '../src/domain/week-plan/weekPlan.types'
import { seedWeekPlan, seedInvalidWeekPlan, readWeekPlans, removeWorkoutDocument } from './firestoreEmulator'
import { readProfile, readBodyWeights, seedBodyWeight } from './firestoreEmulator'
import type { AthleteProfile, BodyWeight } from '../src/domain/profile/profile.types'
import type { WellbeingEntry } from '../src/domain/wellbeing/wellbeing'
import type { AccountSettings, AccountSettingsPatch } from '../src/domain/settings/accountSettings'
import { accountSettingsDocumentSchema } from '../src/infrastructure/firebase/accountSettingsDocumentSchema'
import type { PersonalExercise } from '../src/domain/exercise/exercise'
import { seedRawAccountDocument, readRawAccountCollection } from './firestoreEmulator'
import { combineRecurringWeekRecords, recurringWeekRecordSchema } from '../src/infrastructure/firebase/recurringWeekDocumentSchema'

/** Types a value into a stepper on the exercise screen: tap the value, type, Enter. */
export async function setExerciseValue(page: Page, label: string, text: string) {
  await page.getByRole('button', { name: new RegExp(`^${label}: `) }).click()
  const input = page.getByRole('textbox', { name: label, exact: true })
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveCount(0)
}

export class WorkoutApp {
  private authenticated = false
  private uid = ''
  constructor(readonly page: Page, private readonly serviceWorkers: 'allow' | 'block') {}

  async open(path = '/', email?: string) {
    if (!this.authenticated) {
      const account = await createVerifiedAccount(this.page.request, email)
      this.uid = account.uid
      await this.page.goto(path)
      await signIn(this.page, account)
      if (new URL(path, this.page.url()).pathname === '/profile') {
        await expect(this.page).toHaveURL(path)
      }
      // Enabled only after the first snapshots. That is also when Firestore has
      // registered the pagehide handler that releases the primary lease.
      await openProfile(this.page)
      this.authenticated = true
      if (path === '/profile' && this.serviceWorkers === 'block') {
        await selectProfileTab(this.page, 'Przegląd')
        return
      }
    }
    // ready means the precache is installed, not that clients.claim() has taken
    // control of this document. It can skip a document still loading during
    // activation. Navigate after ready so every later lazy import works offline.
    if (this.serviceWorkers === 'allow') {
      await this.page.evaluate(async () => { await navigator.serviceWorker.ready })
    }
    await this.releaseFirestoreLease()
    const response = await this.page.goto(path)
    if (this.serviceWorkers === 'allow') expect(response?.fromServiceWorker()).toBe(true)
    await expect(this.page.getByRole('main')).toBeVisible()
  }

  async openWorkoutPlans() {
    if (!this.authenticated || new URL(this.page.url()).pathname !== '/profile') await this.open('/profile')
    await this.page.getByRole('navigation', { name: 'Główna nawigacja', exact: true }).filter({ visible: true })
      .getByRole('link', { name: 'Plan', exact: true }).click()
    await this.page.getByRole('radio', { name: 'Moje plany', exact: true }).check()
  }

  async reload() {
    await this.releaseFirestoreLease()
    await this.page.reload()
  }

  private async releaseFirestoreLease() {
    // Firestore keeps the primary lease for 5s unless pagehide marks this client
    // as zombied. A reload that wins that race keeps the next tab on a stale
    // cache, or on the plan-loading state, until the lease expires. That window
    // is the same 5s as the assertion timeout.
    await this.page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
    })
  }

  async seedPlan(plan: WorkoutPlan, { waitUntilRendered = true }: { waitUntilRendered?: boolean } = {}) {
    await seedPlan(this.page.request, this.uid, plan)
    // Skip the render wait only when the current screen deliberately keeps an
    // immutable plan snapshot, e.g. an active player while its source plan is edited.
    if (!waitUntilRendered) return
    // The emulator write stays invisible to this tab until its listener applies it.
    // A reload before that reads an empty persistent cache, and the new tab can keep
    // showing that empty snapshot for the whole 5s primary-lease window. Return only
    // once this tab renders the plan, so the cache already contains it.
    await expect(this.page.getByRole('heading', { name: plan.nameSnapshot, exact: true })).toBeVisible()
  }
  async prepareOffline() {
    await this.page.evaluate(async () => { await navigator.serviceWorker.ready })
    // Activation can skip a document still loading. A new navigation after ready is controlled.
    if (!await this.page.evaluate(() => navigator.serviceWorker.controller !== null)) {
      const url = new URL(this.page.url())
      await this.open(`${url.pathname}${url.search}${url.hash}`)
    }
    await expect.poll(() => this.page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  }

  async readSessions() { return readSessions(this.page.request, this.uid) }
  // This write may reach the tab after seedPlan. openPlayer waits for the player's
  // referenced-skill admission, so callers do not depend on listener order.
  async seedFocusSkill(skill: FocusSkill) { await seedFocusSkill(this.page.request, this.uid, skill) }
  async readFocusSkills() { return readFocusSkills(this.page.request, this.uid) }
  async seedSession(session: WorkoutSession) { await seedSession(this.page.request, this.uid, session) }
  async readPlans() { return readPlans(this.page.request, this.uid) }
  async seedWeekPlan(plan: WeekPlan) { await seedWeekPlan(this.page.request, this.uid, plan) }
  async seedInvalidWeekPlan(weekStart: string) { await seedInvalidWeekPlan(this.page.request, this.uid, weekStart) }
  async readWeekPlans() { return readWeekPlans(this.page.request, this.uid) }
  async readRecurringWeek() { return combineRecurringWeekRecords((await readRawAccountCollection(this.page.request, this.uid, 'recurringWeeks')).map((value) => recurringWeekRecordSchema.parse(value))) }
  async readAccountSettings() {
    const [document] = await readRawAccountCollection(this.page.request, this.uid, 'settings')
    return document ? accountSettingsDocumentSchema.parse(document) : undefined
  }
  async expectAccountSettings(patch: AccountSettingsPatch) {
    // A server assertion can span the documented five-second primary lease after a navigation.
    await expect.poll(() => this.readAccountSettings(), { timeout: 12_000 }).toMatchObject(patch)
  }

  async seedAccountSettings(patch: Partial<AccountSettings>) {
    const previous = await this.readAccountSettings()
    if (!previous) throw new Error('Missing settings document')
    await seedRawAccountDocument(this.page.request, this.uid, 'settings/app', { ...previous, ...patch, updatedAt: new Date().toISOString() })
  }

  async readProfile() { return readProfile(this.page.request, this.uid) }
  async seedProfile(profile: AthleteProfile) {
    await seedRawAccountDocument(this.page.request, this.uid, '', { ...profile, schemaVersion: 1 })
  }
  async seedWellbeing(entry: WellbeingEntry) { return seedRawAccountDocument(this.page.request, this.uid, `readiness/${entry.date}`, { ...entry, schemaVersion: 1 }) }
  async readWellbeing() { return readRawAccountCollection(this.page.request, this.uid, 'readiness') }
  async readExercises() { return await readRawAccountCollection(this.page.request, this.uid, 'exercises') as PersonalExercise[] }
  async readBodyWeights() { return readBodyWeights(this.page.request, this.uid) }
  async seedBodyWeight(weight: BodyWeight) { return seedBodyWeight(this.page.request, this.uid, weight) }
  async removeWorkoutDocument(collection: 'workoutPlans' | 'workoutSessions', id: string) { await removeWorkoutDocument(this.page.request, this.uid, collection, id) }

  async createPlan(name = 'Plan E2E', roundDurationLabel: '1:00' | '3:00' = '1:00') {
    const { page } = this
    await this.open('/workouts/new')
    // A new plan opens on its details subscreen.
    await page.getByRole('radio', { name: 'Boks', exact: true }).check()
    await page.getByRole('textbox', { name: 'Nazwa planu' }).fill(name)
    await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
    await page.getByRole('group', { name: 'Pierwszy blok', exact: true }).getByRole('button', { name: 'Technika', exact: true }).click()

    await this.addCustomExercise('Praca na nogach')
    await setExerciseValue(page, 'Rundy', '2')
    await setExerciseValue(page, 'Czas rundy', roundDurationLabel)
    await setExerciseValue(page, 'Przerwa', '0:30')
    await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()

    await this.addCustomExercise('Walka z cieniem')
    await page.getByRole('radio', { name: 'Ciągłe', exact: true }).click()
    await setExerciseValue(page, 'Czas', '1:00')
    await page.getByRole('button', { name: 'Zatwierdź ćwiczenie', exact: true }).click()

    await this.savePlan()
    await expect(page.getByRole('radio', { name: 'Moje plany', exact: true })).toBeChecked()
    await page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
      .getByRole('link', { name: 'Zobacz plan', exact: true }).click()
    // The list already has the same heading while the details chunk is loading.
    await expect(page).toHaveURL(/\/workouts\/[^/]+$/)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    return page.url()
  }

  private async addCustomExercise(name: string) {
    const { page } = this
    await page.getByRole('button', { name: 'Dodaj ćwiczenie do bloku 1 — Technika', exact: true }).click()
    await page.getByRole('radio', { name: 'Własne ćwiczenie', exact: true }).click()
    await page.getByRole('textbox', { name: 'Nazwa ćwiczenia', exact: true }).fill(name)
    await page.getByRole('button', { name: 'Dalej', exact: true }).click()
  }

  async savePlan() {
    const builderUrl = this.page.url()
    await this.page.getByRole('button', { name: 'Podgląd', exact: true }).click()
    await this.page.getByRole('button', { name: 'Zapisz plan', exact: true }).click()
    await expect(this.page).not.toHaveURL(builderUrl)
  }

  async openPlayer() {
    await this.page.getByRole('link', { name: 'Rozpocznij trening', exact: true }).click()
    await expect(this.page.getByRole('button', { name: 'Rozpocznij trening', exact: true })).toBeVisible()
  }

  async editPlan() {
    await this.page.getByRole('button', { name: 'Więcej opcji planu', exact: true }).click()
    await this.page.getByRole('menuitem', { name: 'Edytuj plan', exact: true }).click()
    await expect(this.page.getByRole('heading', { name: 'Edycja planu', exact: true })).toBeVisible()
  }

  async freezeClock() {
    const time = new Date('2026-11-03T09:00:00Z')
    await this.page.clock.install({ time })
    await this.page.clock.pauseAt(new Date('2026-11-03T10:00:00Z'))
  }

  async startWorkout() {
    const start = this.page.getByRole('button', { name: 'Rozpocznij trening', exact: true })
    if (await start.isVisible()) await start.click()
    await this.page.getByRole('button', { name: 'Zacznij teraz', exact: true }).click()
    await expect(this.page.getByRole('button', { name: 'Pauza', exact: true })).toBeVisible()
  }

  async finishWorkout() {
    await this.freezeClock()
    await this.startWorkout()
    await this.page.clock.fastForward(210_000)
    await this.expectWorkoutSaved()
  }

  async expectWorkoutSaved() {
    // The controlled playback clock also freezes Firestore's task queue; release it after playback.
    await this.page.clock.resume()
    await expect(this.page).toHaveURL(/\/workout-sessions\/[^/]+\/feedback$/)
    const metrics = this.page.getByRole('region', { name: 'Podsumowanie czasu sesji', exact: true })
    await expect(metrics).toBeVisible()
    if (await this.page.evaluate(() => navigator.onLine)) {
      await expect.poll(async () => (await this.readSessions()).length).toBeGreaterThan(0)
      // The emulator REST read can see a write before this client's metadata
      // acknowledges it. Sign-out must wait for that acknowledgement as well.
      await expect(this.page.getByText('Czeka na wysłanie', { exact: true })).toHaveCount(0)
      if (await metrics.getByText('Ćwiczenia', { exact: true }).isVisible()) {
        await expect(this.page.getByText('Zapisano', { exact: true }).first()).toBeVisible()
      }
    }
  }

  async openHistory() {
    await this.open('/progress')
    await this.page.getByRole('radio', { name: 'Historia', exact: true }).click()
    const history = this.page.getByRole('region', { name: 'Historia treningów', exact: true })
    await expect(history.getByText('Ładowanie historii…', { exact: true })).toHaveCount(0)
    // Existing detail/edit scenarios explicitly disclose the compact journal rows.
    const summaries = history.getByRole('article').getByRole('button', { name: /Szczegóły wpisu/ })
    await expect(summaries.first()).toBeVisible()
    for (const summary of await summaries.all()) await summary.click()
    return history
  }

  async setTheme(theme: 'light' | 'dark') {
    await this.page.emulateMedia({ colorScheme: theme })
    await expect(this.page.locator('html')).toHaveAttribute('data-theme', theme)
    // The attribute can change before inherited colors settle in Chromium.
    await expect(this.page.locator('html')).toHaveCSS('color', theme === 'light' ? 'rgb(17, 17, 19)' : 'rgb(244, 244, 241)')
  }
}

export async function openProfile(page: Page) {
  const link = page.getByRole('navigation', { name: 'Główna nawigacja', exact: true }).filter({ visible: true })
    .getByRole('link', { name: 'Profil', exact: true })
  await expect(link).toBeVisible()
  if (new URL(page.url()).pathname !== '/profile') {
    await link.click()
    // The profile heading also matches an in-flight return to its Settings tab.
    await expect(page).toHaveURL('/profile')
  }
  await expect(page.getByRole('heading', { name: 'Profil', exact: true })).toBeVisible()
  await selectProfileTab(page, 'Ustawienia')
  await expect(page.getByRole('button', { name: 'Wyloguj', exact: true })).toBeEnabled()
}

export async function selectProfileTab(page: Page, name: 'Przegląd' | 'Ustawienia') {
  const tab = page.getByRole('radiogroup', { name: 'Profil', exact: true }).getByRole('radio', { name, exact: true })
  if (await tab.getAttribute('aria-checked') === 'false') await tab.click()
  await expect(tab).toBeChecked()
}

export async function expandTrainingSettings(page: Page) {
  await selectProfileTab(page, 'Ustawienia')
  const row = page.getByRole('button', { name: /^Sygnały i przygotowanie/ })
  if (await row.getAttribute('aria-expanded') === 'false') await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
}

export async function expandProfileSection(page: Page, title: string) {
  await selectProfileTab(page, 'Przegląd')
  const button = page.getByRole('region', { name: title, exact: true }).getByRole('button').first()
  if (await button.getAttribute('aria-expanded') === 'false') await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
}

export const test = base.extend<{ app: WorkoutApp }>({
  app: async ({ page, serviceWorkers }, provideApp) => {
    await provideApp(new WorkoutApp(page, serviceWorkers))
  },
})

export { expect }
