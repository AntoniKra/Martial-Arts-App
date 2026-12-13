import { test, expect } from './fixtures'
import { createVerifiedAccount, signIn } from './authEmulator'
import { seedPlan } from './firestoreEmulator'
import { block, roundsExercise, workoutPlan } from '../src/test/workoutBuilders'

test.use({ serviceWorkers: 'allow', screenshot: 'off' })

test('opens workouts offline after the first visit with a service worker', async ({ app, page, context }) => {
  // Visit only the start page online: /workouts must come from the cached app shell.
  await app.open()
  // Do not wait for this page to become controlled. open() navigates twice; if the worker activates
  // while the second document is still loading, clients.claim() skips it and the page stays
  // uncontrolled for good. Once ready resolves, every new navigation is handled by the worker.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  try {
    const response = await page.goto('/workouts')
    expect(response?.fromServiceWorker()).toBe(true)
    await expect(page).toHaveURL('/progress/week?tab=plans')
    await expect(page.getByRole('radio', { name: 'Moje plany', exact: true })).toBeChecked()
  } finally {
    await context.setOffline(false)
  }
})

test('opens the unvisited builder and player offline from the precache', async ({ app, page, context }) => {
  await app.open()
  const plan = workoutPlan([block('bag', [roundsExercise('jab', 2, 120, 30)], 'bag')])
  await app.seedPlan(plan)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  try {
    const builder = await page.goto('/workouts/new')
    expect(builder?.fromServiceWorker()).toBe(true)
    await expect(page.getByRole('textbox', { name: 'Nazwa planu' })).toBeVisible()
    const player = await page.goto(`/workouts/${plan.id}/active`)
    expect(player?.fromServiceWorker()).toBe(true)
    await expect(page.getByRole('button', { name: 'Rozpocznij trening', exact: true })).toBeVisible()
    await app.startWorkout()
    await expect(page.getByRole('heading', { name: 'Exercise jab', exact: true })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})

test('renders Start after login and from the service worker with a cached plan', async ({ page, context }) => {
  const account = await createVerifiedAccount(page.request)
  const plan = workoutPlan([block('bag', [roundsExercise('jab', 2, 120, 30)], 'bag')])
  await seedPlan(page.request, account.uid, plan)
  await page.addInitScript(() => {
    let paintedApp = false
    const inspect = () => {
      const root = document.getElementById('root')
      if (root?.firstElementChild) paintedApp = true
      else if (paintedApp) document.documentElement.dataset.emptyAppFrame = 'true'
      requestAnimationFrame(inspect)
    }
    requestAnimationFrame(inspect)
  })

  await page.goto('/login')
  await signIn(page, account)
  await expect(page.getByRole('heading', { name: 'Start', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: plan.nameSnapshot, exact: true })).toBeVisible()
  expect(await page.locator('html').getAttribute('data-empty-app-frame')).toBeNull()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })

  await context.setOffline(true)
  try {
    const response = await page.goto('/')
    expect(response?.fromServiceWorker()).toBe(true)
    await expect(page.getByRole('heading', { name: 'Start', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: plan.nameSnapshot, exact: true })).toBeVisible()
    expect(await page.locator('html').getAttribute('data-empty-app-frame')).toBeNull()
  } finally { await context.setOffline(false) }
})
