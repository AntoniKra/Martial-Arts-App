import { test, expect } from './fixtures'
import { block, continuousExercise, workoutPlan } from '../src/test/workoutBuilders'
import { sessionStep, workoutSession } from '../src/test/workoutSessionBuilders'

test('creates a plan in the builder and persists it on the list', async ({ app, page }) => {
  const planUrl = await app.createPlan('Plan z kreatora')
  await app.open('/workouts')
  const plan = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Plan z kreatora', exact: true }) })
  await expect(plan).toHaveCount(1)
  await plan.getByRole('link', { name: 'Zobacz plan', exact: true }).click()
  await expect(page).toHaveURL(planUrl)
  await expect(page.getByRole('heading', { name: 'Plan z kreatora', exact: true })).toBeVisible()
})

test('shows a plan exercise rating average only from three ratings', async ({ app, page }, info) => {
  const jab = { ...continuousExercise('jab', 60), combinationId: 'library-jab', exerciseNameSnapshot: 'Lewy prosty i odejście' }
  const dodge = { ...continuousExercise('dodge', 60), combinationId: 'library-dodge', exerciseNameSnapshot: 'Uniki z zejściem z linii' }
  const plan = { ...workoutPlan([block('block-1', [jab, dodge])]), nameSnapshot: 'Boks · Technika i obrona' }

  await app.open('/workouts')
  await app.seedPlan(plan)
  await page.getByRole('link', { name: 'Zobacz plan', exact: true }).click()
  const rows = page.getByRole('region', { name: 'Blok 1 · Technika', exact: true }).getByRole('listitem')
  const jabRow = rows.filter({ has: page.getByRole('heading', { name: jab.exerciseNameSnapshot, exact: true }) })
  const dodgeRow = rows.filter({ has: page.getByRole('heading', { name: dodge.exerciseNameSnapshot, exact: true }) })
  await expect(jabRow).toBeVisible()
  await expect(dodgeRow).toBeVisible()

  for (const [index, rating] of [3, 4, 4].entries()) {
    const steps = [jab, dodge].map((exercise) => sessionStep({
      playbackStepId: `previous-step-${exercise.id}`,
      workoutItemId: `previous-item-${exercise.id}`,
      combinationId: exercise.combinationId,
      nameSnapshot: `Previous ${exercise.id}`,
    }))
    const ratedSteps = index < 2 ? steps : steps.slice(0, 1)
    await app.seedSession(workoutSession({
      id: `rating-session-${index}`,
      workoutPlanId: 'previous-plan',
      stepResults: steps,
      exerciseRatings: ratedSteps.map(({ workoutItemId, nameSnapshot, blockType }) => ({ workoutItemId, nameSnapshot, blockType, rating })),
    }))
  }

  await expect(jabRow).toHaveAccessibleName('Lewy prosty i odejście, średnia 3,7 z 3 ocen')
  await expect(jabRow.getByText('3,7', { exact: true })).toBeVisible()
  await expect(jabRow.getByText('śr. · 3', { exact: true })).toBeVisible()
  await expect(dodgeRow.getByText(/śr\.|^3,5$/)).toHaveCount(0)
  await expect(dodgeRow).not.toHaveAccessibleName(/średnia/)

  if (info.project.name === 'phone' && info.repeatEachIndex === 0) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => document.fonts.ready)
    await info.attach('plan-details-ratings-390', { body: await page.screenshot(), contentType: 'image/png' })
  }
})

test('renames and deletes a plan while preserving the completed workout', async ({ app, page }) => {
  const planUrl = await app.createPlan('Plan przed edycją')
  await app.openPlayer()
  await app.finishWorkout()
  await app.open(planUrl)
  await app.editPlan()
  await page.getByRole('button', { name: /^Dane planu: / }).click()
  await page.getByRole('textbox', { name: 'Nazwa planu' }).fill('Plan po edycji')
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
  await app.savePlan()
  await expect(page.getByRole('heading', { name: 'Plan po edycji', exact: true })).toBeVisible()
  await app.open('/workouts')
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Plan po edycji', exact: true }) })
    .getByRole('link', { name: 'Zobacz plan', exact: true }).click()
  await page.getByRole('button', { name: 'Więcej opcji planu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Usuń plan', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Usunąć plan?', exact: true })
  await expect(dialog.getByRole('button', { name: 'Anuluj', exact: true })).toBeFocused()
  await dialog.getByRole('button', { name: 'Usuń plan', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Plan został usunięty.' }))
    .toHaveText('Plan został usunięty. Treningi w historii pozostają dostępne.')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Brak zapisanych planów', exact: true })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Plan został usunięty.' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Plan po edycji', exact: true })).toHaveCount(0)
  const history = await app.openHistory()
  await expect(history.getByRole('heading', { name: 'Plan przed edycją', exact: true })).toBeVisible()
  await expect(history.getByRole('article')).toHaveCount(1)
  await expect(history.getByText('2/2 ćwiczeń', { exact: true })).toBeVisible()
})

test('uses plan options with the keyboard and keeps the plan when deletion is cancelled', async ({ app, page }) => {
  const plan = workoutPlan([block('technique', [continuousExercise('shadowboxing', 60)])])
  await app.open('/workouts')
  await app.seedPlan(plan)
  await page.getByRole('link', { name: 'Zobacz plan', exact: true }).click()

  const trigger = page.getByRole('button', { name: 'Więcej opcji planu', exact: true })
  const menu = page.getByRole('menu', { name: 'Więcej opcji planu', exact: true })
  const edit = menu.getByRole('menuitem', { name: 'Edytuj plan', exact: true })
  const settings = menu.getByRole('menuitem', { name: 'Ustawienia treningu w Profilu', exact: true })
  const remove = menu.getByRole('menuitem', { name: 'Usuń plan', exact: true })
  await expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
  await trigger.press('Enter')
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(edit).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(settings).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(remove).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(trigger).toBeFocused()

  const dialog = page.getByRole('dialog', { name: 'Usunąć plan?', exact: true })
  const cancel = dialog.getByRole('button', { name: 'Anuluj', exact: true })
  await trigger.press('Enter')
  await page.keyboard.press('ArrowUp')
  await expect(remove).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog.getByText(plan.nameSnapshot, { exact: true })).toBeVisible()
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()

  await trigger.click()
  await remove.click()
  await cancel.click()
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  await expect.poll(() => app.readPlans()).toMatchObject([plan])

  await trigger.click()
  await expect(edit).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(settings).toBeFocused()
  await page.keyboard.press('Space')
  await expect(page).toHaveURL(/\/profile\?tab=ustawienia#profile-training$/)
  await expect(page.locator('#profile-training')).toBeVisible()
})

test('keeps the last timeline row above the docked start action in both themes', async ({ app, page }, info) => {
  test.skip(info.project.name !== 'phone', 'Checks the requested phone and desktop viewports together.')
  const exercises = [
    'Walka z cieniem', 'Lewy prosty i odejście', 'Krok w bok po kombinacji', 'Podwójny lewy prosty',
    'Kontra po zbiciu', 'Prawy prosty po odchyleniu', 'Zejście z linii', 'Unik pod sierpowym',
    'Praca na dystansie', 'Obrona po kombinacji', 'Kombinacja na worku', 'Luźna praca nóg',
  ]
  const plan = {
    ...workoutPlan(exercises.map((exerciseNameSnapshot, index) => block(`block-${index + 1}`, [{
      ...continuousExercise(`item-${index + 1}`, 60),
      exerciseNameSnapshot,
    }]))),
    nameSnapshot: 'Boks · Tempo i praca nóg',
    mainGoal: 'Utrzymuj gardę i wychodź z linii po każdej kombinacji.',
  }
  await app.open('/workouts')
  await app.seedPlan(plan)
  await page.getByRole('link', { name: 'Zobacz plan', exact: true }).click()

  const row = page.getByRole('region', { name: 'Blok 12 · Technika', exact: true }).getByRole('listitem')
  const start = page.getByRole('link', { name: 'Rozpocznij trening', exact: true })
  const trigger = page.getByRole('button', { name: 'Więcej opcji planu', exact: true })
  const bar = page.locator('.workout-plan-start-bar')
  for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport)
    for (const theme of ['dark', 'light'] as const) {
      await app.setTheme(theme)
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        window.scrollTo(0, 0)
      })
      await expect(start).toBeInViewport({ ratio: 1 })
      await expect(row).not.toBeInViewport()
      const initialBarTop = await bar.evaluate((node) => node.getBoundingClientRect().top)
      if (viewport.width < 768) {
        const navTop = await page.locator('.bottom-navigation').evaluate((node) => node.getBoundingClientRect().top)
        const barBottom = await bar.evaluate((node) => node.getBoundingClientRect().bottom)
        expect(barBottom).toBe(navTop)
      }
      const screenshotName = `plan-details-${viewport.width}-${theme}`
      await info.attach(screenshotName, { body: await page.screenshot(), contentType: 'image/png' })
      await trigger.click()
      await expect(page.getByRole('menu')).toBeVisible()
      await info.attach(`${screenshotName}-menu`, { body: await page.screenshot(), contentType: 'image/png' })
      await page.getByRole('menuitem', { name: 'Usuń plan', exact: true }).click()
      await expect(page.getByRole('dialog', { name: 'Usunąć plan?', exact: true })).toBeVisible()
      await info.attach(`${screenshotName}-dialog`, { body: await page.screenshot(), contentType: 'image/png' })
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      await trigger.press('Tab')
      await expect(start).toBeFocused()
      await expect(start).toHaveCSS('outline-offset', '-6px')
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await expect(row).toBeInViewport({ ratio: 1 })
      await expect(start).toBeInViewport({ ratio: 1 })
      const rowBottom = await row.evaluate((node) => node.getBoundingClientRect().bottom)
      const barTop = await bar.evaluate((node) => node.getBoundingClientRect().top)
      expect(rowBottom).toBeLessThanOrEqual(barTop)
      // The page can end on a fractional CSS pixel while the scroll offset is rounded.
      expect(Math.abs(barTop - initialBarTop)).toBeLessThanOrEqual(1)
    }
  }
  await app.openPlayer()
})

test('"Poprzedni" restarts the step after three seconds and goes back before that', async ({ app, page }) => {
  await app.createPlan('Trening z cofaniem')
  await app.openPlayer()
  await app.freezeClock()
  await app.startWorkout()
  const previous = page.getByRole('button', { name: 'Poprzedni etap', exact: true })

  // First step: always restarts.
  await page.clock.runFor(10_000)
  await expect(page.getByText('Pozostały czas: 50 sekund', { exact: true })).toBeAttached()
  await previous.click()
  await expect(page.getByText('Pozostały czas: 1 minuta', { exact: true })).toBeAttached()

  // Rest after the first round, within three seconds: back to the round.
  await page.clock.runFor(62_000)
  await expect(page.getByText('Pozostały czas: 28 sekund', { exact: true })).toBeAttached()
  await previous.click()
  await expect(page.getByText('Pozostały czas: 1 minuta', { exact: true })).toBeAttached()

  // Rest again, after more than three seconds: the rest starts over.
  await page.clock.runFor(65_000)
  await expect(page.getByText('Pozostały czas: 25 sekund', { exact: true })).toBeAttached()
  await previous.click()
  await expect(page.getByText('Pozostały czas: 30 sekund', { exact: true })).toBeAttached()
})

test('plays, pauses and resumes through rounds and rest with correct history totals', async ({ app, page }) => {
  await app.createPlan('Trening z zegarem')
  await app.openPlayer()
  await app.freezeClock()
  await expect(page.getByText('Pozostały czas: 1 minuta', { exact: true })).toBeAttached()
  await app.startWorkout()
  await page.clock.runFor(10_000)
  await expect(page.getByText('Pozostały czas: 50 sekund', { exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Pauza', exact: true }).click()
  await page.clock.runFor(90_000)
  await expect(page.getByText('WSTRZYMANO', { exact: true })).toBeVisible()
  await expect(page.getByText('Pozostały czas: 50 sekund', { exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Wznów', exact: true }).click()
  await page.clock.runFor(50_000)
  await expect(page.getByText('Pozostały czas: 30 sekund', { exact: true })).toBeAttached()
  await page.clock.runFor(30_000)
  await expect(page.getByText('Pozostały czas: 1 minuta', { exact: true })).toBeAttached()
  await page.clock.runFor(60_000)
  await expect(page.getByRole('heading', { name: 'Walka z cieniem', exact: true })).toBeVisible()
  await page.clock.runFor(60_000)
  await app.expectWorkoutSaved()

  const history = await app.openHistory()
  await expect(history.getByRole('article')).toHaveCount(1)
  await expect(history.getByRole('heading', { name: 'Trening z zegarem', exact: true })).toBeVisible()
  // Per domain-model.md: 210 seconds include round rest, but exclude the 90-second pause.
  // UI rounds up to 4 min; including the pause would incorrectly show 5 min.
  await expect(history.getByRole('button', { name: /4 min.*Szczegóły wpisu/ })).toBeVisible()
  await expect(history.getByRole('article').getByRole('definition').filter({ hasText: /^4 min$/ })).toBeVisible()
  await expect(history.getByText('11:05', { exact: true })).toBeVisible()
  await expect(history.getByText('zakończenie 11:05', { exact: true })).toBeVisible()
  await expect(history.getByText('2/2 ćwiczeń', { exact: true })).toBeVisible()
  await expect(history.getByText('2/2 rund', { exact: true })).toBeVisible()
})
