import { block, roundsExercise, workoutPlan } from '../src/test/workoutBuilders'
import { expandProfileSection, test, expect } from './fixtures'

for (const theme of ['dark', 'light'] as const) {
  test(`verifies audited cards, touch targets and no-work headings in ${theme} theme`, async ({ app, page }, testInfo) => {
    await app.open('/')
    await app.setTheme(theme)
    const exercise = { ...roundsExercise('exercise-1', 2, 60, 30), exerciseNameSnapshot: 'Praca na nogach' }
    const plan = { ...workoutPlan([block('block-1', [exercise])]), nameSnapshot: 'Technika bokserska' }
    await app.seedPlan(plan)
    const screenshot = async (name: string) => {
      if (process.env.CAPTURE_SCREENSHOTS !== '1' || testInfo.project.name !== 'phone') return
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: testInfo.outputPath(`${name}-${theme}.png`) })
    }

    await app.open('/workouts')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plan')
    await expect(page.getByRole('radio', { name: 'Moje plany', exact: true })).toBeChecked()
    await expect(page.getByRole('button', { name: 'Wstecz', exact: true })).toHaveCount(0)
    await expect(page.getByRole('article').getByText('ok. 2:30', { exact: true })).toBeVisible()
    const main = page.getByRole('main')
    const bottomPadding = await main.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))
    const navigation = page.getByRole('navigation', { name: 'Główna nawigacja', exact: true })
    if ((page.viewportSize()?.width ?? 0) < 768) {
      const navigationHeight = await navigation.evaluate((element) => element.getBoundingClientRect().height)
      // 28 px above the bar: the diamond rises 16 px (with its ring), plus a 12 px gap.
      expect(bottomPadding - navigationHeight).toBe(28)
    } else {
      expect(bottomPadding).toBe(32)
    }
    await screenshot('plans')
    await app.open('/')
    const featured = page.getByRole('region', { name: 'Szybki start', exact: true })
    await expect(featured.locator('.home-param-chip')).toHaveText(['2 × 1:00', 'przerwa 0:30', '2:30', '1 blok'])
    await expect(featured.getByRole('link', { name: 'Rozpocznij plan', exact: true })).toHaveAttribute('href', `/workouts/${plan.id}/active`)
    const startAction = featured.getByRole('link', { name: 'Rozpocznij plan', exact: true })
    await expect(startAction).toHaveClass(/home-primary-action/)
    await expect(startAction).toHaveCSS('border-top-width', '1px')
    await expect(startAction).toHaveCSS('color', 'rgb(255, 255, 255)')
    // Start can re-render while data settles; poll so a detached node does not report an empty style.
    await expect.poll(() => startAction.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain('rgb(88, 8, 20)')
    await expect(startAction.locator('svg')).toHaveCSS('color', 'rgb(240, 117, 58)')
    await screenshot('featured')

    await app.open(`/workouts/${plan.id}`)
    await expect(page.getByRole('button', { name: 'Wstecz', exact: true })).toBeVisible()
    await app.openPlayer()
    await expect(page.getByRole('main').locator('header').getByRole('button')).toHaveCount(1)
    await expect(page.getByRole('main').locator('header')).toContainText('Etap 1 z 3')
    await app.freezeClock()
    await app.startWorkout()
    await expect(main).toHaveAttribute('data-phase', 'work')
    await expect(main).toHaveCSS('background-color', theme === 'dark' ? 'rgb(84, 8, 21)' : 'rgb(250, 230, 233)')
    await expect(main.locator('.arc-phase-opening')).toHaveText('PRACA')
    const arcSize = page.viewportSize()!.width <= 360 ? '240px' : '260px'
    await expect(main.locator('.timer-svg-2b')).toHaveCSS('width', arcSize)
    await expect(main.locator('.timer-svg-2b')).toHaveCSS('height', arcSize)
    await screenshot('player-work')
    await page.clock.fastForward(90_000)
    await page.getByRole('button', { name: 'Następny etap', exact: true }).click()
    await app.expectWorkoutSaved()
    await expect(page.getByRole('heading', { name: plan.nameSnapshot, exact: true, level: 1 })).toBeVisible()
    await expect(page.getByText('Trening częściowy', { exact: true })).toBeVisible()
    const back = page.getByRole('button', { name: 'Wstecz', exact: true })
    const backSize = await back.boundingBox()
    expect(backSize!.height).toBe(44)
    expect(backSize!.width).toBe(44)
    const others = page.getByRole('button', { name: /^Pozostałe ćwiczenia/ })
    await expect(others).toHaveAttribute('aria-expanded', 'false')
    await expect(others).toHaveCSS('min-height', '44px')
    expect((await others.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await page.getByRole('textbox', { name: 'Notatka do treningu · opcjonalnie', exact: true }).evaluate((element) => getComputedStyle(element).resize)).toBe('none')
    const noteHeight = (await page.getByRole('textbox', { name: 'Notatka do treningu · opcjonalnie', exact: true }).boundingBox())!.height
    expect(noteHeight).toBeGreaterThanOrEqual(84)
    expect(noteHeight).toBeLessThanOrEqual(88)
    const save = page.getByRole('button', { name: 'Zapisz oceny', exact: true })
    await expect(save).toHaveCSS('min-height', '52px')
    await expect(save).toHaveCSS('background-image', /linear-gradient/)

    const history = await app.openHistory()
    const card = history.getByRole('article')
    await expect(card.getByText('0/1 ćwiczeń', { exact: true })).toBeVisible()
    await expect(card.getByText('1/2 rund', { exact: true })).toBeVisible()
    const measureTouchTarget = async (label: string) => {
      const measurement = await card.getByRole('button', { name: label, exact: true }).evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return { height: rect.height, width: rect.width }
      })
      expect(measurement.height).toBeGreaterThanOrEqual(44)
      expect(measurement.width).toBeGreaterThanOrEqual(44)
      return { label, ...measurement }
    }
    const measurements = [await measureTouchTarget('Dodaj notatkę'), await measureTouchTarget('Usuń wpis')]
    await screenshot('history')
    await card.getByRole('button', { name: 'Dodaj notatkę', exact: true }).click()
    await card.getByRole('textbox').fill('Zachowaj kontrolę dystansu.')
    await card.getByRole('button', { name: 'Zapisz', exact: true }).click()
    const edit = card.getByRole('button', { name: 'Edytuj notatkę', exact: true })
    await expect(edit).toBeVisible()
    measurements.push(await measureTouchTarget('Edytuj notatkę'))
    expect(measurements).toHaveLength(3)
    if (process.env.CAPTURE_TEST_REPORTS !== '0') await testInfo.attach('touch-targets', { body: JSON.stringify(measurements, null, 2), contentType: 'application/json' })
    await card.getByRole('button', { name: 'Usuń wpis', exact: true }).click()
    await expect(card.getByText('Czy na pewno chcesz usunąć ten wpis? Tej operacji nie można cofnąć.')).toBeVisible()
    await card.getByRole('button', { name: 'Anuluj', exact: true }).click()

    await app.open('/')
    const recent = page.getByRole('region', { name: 'Ostatnia sesja', exact: true })
    await expect(recent.getByRole('link').filter({ has: page.getByRole('heading', { name: plan.nameSnapshot, exact: true }) })).toHaveAttribute('href', /\/report$/)
    await expect(recent.locator('a[href$="?rpe=1"]')).toHaveCount(0)
    const todo = page.getByRole('region', { name: 'Do uzupełnienia', exact: true })
    await expect(todo).toContainText('1 zadanie')
    await expect(todo.getByRole('link', { name: /^Oceń trening \(RPE\)/ })).toHaveAttribute('href', /\/feedback\?rpe=1$/)
    await recent.scrollIntoViewIfNeeded()
    await screenshot('recent-session')

    await app.open(`/workouts/${plan.id}`)
    await app.openPlayer()
    await app.startWorkout()
    for (let index = 0; index < 3; index += 1) {
      await page.getByRole('button', { name: 'Następny etap', exact: true }).click()
    }
    await expect(page.getByRole('heading', { name: 'Nie zapisano treningu', exact: true })).toBeVisible()
    await expect(page.getByText('Trening niezapisany', { exact: true })).toBeVisible()
    await screenshot('no-work')

    await app.open('/profile')
    await expandProfileSection(page, 'Samopoczucie')
    await page.getByRole('link', { name: 'Włącz Samopoczucie', exact: true }).click()
    await page.getByRole('switch', { name: 'Mam ukończone 18 lat.' }).check()
    await page.getByRole('switch', { name: /^Wyrażam wyraźną zgodę/ }).check()
    await page.getByRole('button', { name: 'Włącz Samopoczucie', exact: true }).click()
    await expect.poll(async () => (await app.readProfile())?.wellbeingConsent).toMatchObject({ adultConfirmed: true })
    await app.open('/')
    await page.getByRole('button', { name: /^Jak się dziś czujesz\?/ }).click()
    const wellbeing = page.getByRole('form', { name: 'Samopoczucie', exact: true })
    const wellbeingProgress = wellbeing.getByRole('progressbar')
    await expect(wellbeingProgress).toHaveCSS('height', '4px')
    for (let step = 1; step <= 4; step += 1) {
      const tile = wellbeing.getByRole('radiogroup').locator('label').first()
      await expect(tile).toHaveCSS('height', '44px')
      await tile.click()
      await expect(wellbeingProgress).toHaveAttribute('aria-valuenow', String(step))
      await wellbeing.getByRole('button', { name: 'Dalej', exact: true }).click()
    }
    const wellbeingNote = wellbeing.getByRole('textbox')
    await expect(wellbeingNote).toHaveCSS('min-height', '56px')
    await expect(wellbeingNote).toHaveCSS('font-size', '16px')
    const wellbeingSave = wellbeing.getByRole('button', { name: 'Zapisz samopoczucie', exact: true })
    await expect(wellbeingSave).toHaveCSS('min-height', '52px')
    await expect(wellbeingSave).toHaveCSS('border-top-width', '1px')
    await expect(wellbeingSave).toHaveCSS('color', 'rgb(255, 255, 255)')
    expect(await wellbeingSave.evaluate((element) => getComputedStyle(element).backgroundImage))
      .toContain(theme === 'dark' ? 'rgb(88, 8, 20)' : 'rgb(138, 12, 32)')
    const lines = await wellbeingSave.evaluate((element) => {
      const text = document.createRange()
      text.selectNode(element.lastChild!)
      return text.getClientRects().length
    })
    expect(lines).toBe(1)
    await expect(wellbeing.getByRole('button', { name: 'Nie dziś', exact: true })).toHaveCSS('min-height', '44px')
  })
}
