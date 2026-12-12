import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures'
import { sessionStep, workoutSession } from '../src/test/workoutSessionBuilders'
import type { FocusSkill } from '../src/domain/focus-skill/focusSkill.types'
import { selectRpe } from './rpeSlider'

test.use({ screenshot: 'off', trace: 'off', video: 'off' })
const instant = '2026-11-01T10:00:00.000Z'
const skill: FocusSkill = { id: 'guard', name: 'Powrót do gardy', criterion: 'Ręce wracają do policzków.',
  openCorrection: { problem: 'Opuszczam rękę.', fix: 'Dotykam policzka.', sessionId: 'old', workoutDate: '2026-11-01' },
  archivedAt: null, createdAt: instant, updatedAt: instant }
const focus = { workoutItemId: 'focus', focusSkillId: skill.id, skillNameSnapshot: skill.name, criterionSnapshot: skill.criterion,
  blockType: 'pads' as const, assessment: null, correction: null, previousCorrectionCheck: null }
const current = workoutSession({ id: 'clarity', status: 'partial', rpe: 5, rpeRecordedAt: instant,
  stepResults: [sessionStep({ workoutItemId: 'focus', blockType: 'pads' }),
    sessionStep({ playbackStepId: 'skip', workoutItemId: 'skip', outcome: 'skipped', performedDurationSeconds: 0 }),
    sessionStep({ playbackStepId: 'other', workoutItemId: 'other', nameSnapshot: 'Praca na nogach' })],
  focusRatings: [focus, { ...focus, workoutItemId: 'skip', focusSkillId: 'skip-skill', skillNameSnapshot: 'Niski kop' }],
})
const previous = { ...current, id: 'old', workoutDate: '2026-11-01', startedAt: instant, completedAt: instant,
  focusRatings: [{ ...focus, assessment: 5 as const }] }

test('lays out the simplified plan summary in both themes', async ({ app, page }, info) => {
  await app.open('/progress?tab=history')
  await app.seedFocusSkill(skill)
  const completed = { ...current, id: 'completed', status: 'completed' as const }
  await app.seedSession(current)
  await app.seedSession(completed)
  const history = page.getByRole('region', { name: 'Historia treningów', exact: true })
  // Wait for both sessions to reach the tab before visiting their summaries on reload.
  for (const session of [current, completed]) {
    await expect(history.locator(`a[href="/workout-sessions/${session.id}/feedback"]`)).toHaveCount(1)
  }

  for (const [session, statusText, theme, width] of [
    [current, 'Trening częściowy', 'dark', 360],
    [completed, 'Trening ukończony', 'light', 390],
  ] as const) {
    if (info.project.name === 'phone') await page.setViewportSize({ width, height: 800 })
    await app.open(`/workout-sessions/${session.id}/feedback`)
    await app.setTheme(theme)
    const header = page.locator('header.screen-header')
    const heading = header.getByRole('heading', { name: session.workoutPlanNameSnapshot, exact: true, level: 1 })
    const status = header.getByText(statusText, { exact: true })
    const back = header.getByRole('button', { name: 'Wstecz', exact: true })
    const saved = header.getByText('Zapisano', { exact: true })
    const metrics = page.getByRole('region', { name: 'Podsumowanie czasu sesji', exact: true })
    const rpe = page.getByRole('region', { name: 'RPE · zmęczenie całym treningiem', exact: true })
    const focusSection = page.getByRole('region', { name: 'Elementy do poprawy', exact: true })
    await expect(heading).toBeVisible()
    await expect(status).toBeVisible()
    await expect(heading).toHaveCSS('font-family', /^"?Archivo Variable"?,/)
    await expect(heading).toHaveCSS('font-size', info.project.name === 'phone' && width === 360 ? '20px' : '22px')
    await expect(heading).toHaveCSS('font-weight', '800')
    await expect(heading).toHaveCSS('overflow-wrap', 'anywhere')
    await expect(status).toHaveCSS('text-transform', 'uppercase')
    await expect(metrics.locator('dt')).toHaveText(['Trening', 'Praca', 'Ćwiczenia'])
    await expect(metrics.locator('dd').first()).toHaveCSS('font-size', info.project.name === 'phone' && width === 360 ? '34px' : '36px')
    await expect(metrics.locator('dd').nth(1)).toHaveCSS('font-size', '20px')
    await expect(back).toHaveCSS('width', '44px')
    await expect(back).toHaveCSS('height', '44px')
    await expect(back.locator('svg[aria-hidden="true"] path')).toHaveAttribute('d', 'm15 18-6-6 6-6')
    await expect(saved).toBeVisible()
    await page.evaluate(async () => { await document.fonts.ready })
    expect(await heading.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(await heading.evaluate((element) => element.clientWidth))
    const headingBox = (await heading.boundingBox())!
    const headerBox = (await header.boundingBox())!
    const backBox = (await back.boundingBox())!
    const savedBox = (await saved.boundingBox())!
    const statusBox = (await status.boundingBox())!
    const metricsBox = (await metrics.boundingBox())!
    const rpeBox = (await rpe.boundingBox())!
    const focusBox = (await focusSection.boundingBox())!
    expect(savedBox.y).toBeGreaterThanOrEqual(backBox.y)
    expect(savedBox.y + savedBox.height).toBeLessThanOrEqual(backBox.y + backBox.height)
    expect(backBox.x + backBox.width).toBeLessThan(headingBox.x)
    expect(headingBox.x + headingBox.width).toBeLessThan(savedBox.x)
    expect(statusBox.y + statusBox.height).toBeLessThan(headingBox.y)
    expect(metricsBox.y - headerBox.y - headerBox.height).toBe(16)
    expect(rpeBox.y - metricsBox.y - metricsBox.height).toBe(20)
    expect(focusBox.y - rpeBox.y - rpeBox.height).toBe(20)
    await expect(page.getByText('Zapisane w dzienniku. Oceny dopiszą się do wpisu.', { exact: true })).toHaveCount(0)
    await expect(page.getByText('RPE przypomnimy na stronie głównej, jeśli zamkniesz ekran wcześniej.', { exact: true })).toHaveCount(0)

    const others = page.getByRole('button', { name: 'Pozostałe ćwiczenia 0/1 ocenione', exact: true })
    for (const badge of [focusSection.getByText('0/2 ocenione', { exact: true }), others.getByText('0/1 ocenione', { exact: true })]) {
      await expect(badge).toBeVisible()
      await expect(badge).toHaveCSS('border-radius', '0px')
      await expect(badge).toHaveCSS('text-transform', 'none')
      await expect(badge).toHaveClass(/\bis-assessed\b/)
    }
    await expect(others.getByText('Pozostałe ćwiczenia', { exact: true })).toBeVisible()
    await expect(others.getByText(/opcjonalnie|oceniono/)).toHaveCount(0)
  }
})

test('wraps the long workout summary title before the saved badge at 200% text size', async ({ app, page }, info) => {
  test.skip(info.project.name !== 'phone', 'Checks reflow at 360px.')
  const session = { ...current, workoutPlanNameSnapshot: 'Garda i wyjście po kombinacji z powrotem do pozycji wyjściowej' }
  await app.open('/workouts')
  await app.seedSession(session)
  await app.open(`/workout-sessions/${session.id}/feedback`)
  const header = page.locator('header.screen-header')
  const heading = header.getByRole('heading', { name: session.workoutPlanNameSnapshot, exact: true, level: 1 })
  const saved = header.getByText('Zapisano', { exact: true })
  await expect(heading).toBeVisible()

  for (const size of ['100%', '200%']) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = value }, size)
    await expect(heading).toHaveCSS('font-size', size === '200%' ? '40px' : '20px')
    await expect(saved).toHaveCSS('font-size', size === '200%' ? '20px' : '10px')
    await page.evaluate(() => document.fonts.ready)
    expect(await heading.evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return range.getClientRects().length
    })).toBeGreaterThan(1)
    const [headerBox, titleBox, savedBox] = await Promise.all([header.boundingBox(), heading.boundingBox(), saved.boundingBox()])
    if (size === '200%') expect(savedBox!.y + savedBox!.height).toBeLessThan(titleBox!.y)
    else expect(titleBox!.x + titleBox!.width).toBeLessThan(savedBox!.x)
    expect(savedBox!.x + savedBox!.width).toBeLessThanOrEqual(headerBox!.x + headerBox!.width)
    if (process.env.HEADERS_H1C_SCREENSHOTS === '1') {
      await page.screenshot({ path: info.outputPath(`plan-summary-${size.replace('%', '')}.png`) })
    }
  }
})

test('limits the wait for a workout missing from cache and recovers when Listen answers', async ({ app, page, context }) => {
  const cached = { ...previous, workoutPlanNameSnapshot: 'Trening z pamięci podręcznej' }
  await app.open('/progress?tab=history')
  await app.seedSession(cached)
  await expect(page.getByRole('heading', { name: cached.workoutPlanNameSnapshot, exact: true })).toBeVisible()

  let stall = true
  await page.route('**/Listen/channel**', (route) => stall ? route.abort() : route.continue())
  // Seed the target while the tab cannot receive it, leaving only the earlier workout in cache.
  await context.setOffline(true)
  await app.seedSession(current)
  await context.setOffline(false)
  await page.clock.install()
  await app.open(`/workout-sessions/${current.id}/feedback`)

  await expect(page.getByRole('status').filter({ hasText: 'Ładowanie podsumowania…' })).toBeVisible()
  await page.clock.fastForward(10_000)
  await expect(page.getByRole('heading', { name: 'Nie znaleziono podsumowania', exact: true })).toBeVisible()

  stall = false
  await context.setOffline(true)
  await context.setOffline(false)
  await expect(page.getByRole('heading', { name: current.workoutPlanNameSnapshot, exact: true })).toBeVisible()
})

for (const theme of ['dark', 'light'] as const) {
  test(`chooses rising bars with keyboard, explains skipped work and saves unchanged keys in ${theme}`, async ({ app, page }) => {
    await app.open('/progress')
    await app.seedFocusSkill(skill)
    await app.seedSession(previous)
    await app.seedSession(current)
    // Let the open tab apply the emulator writes before a reload hands off the cache.
    await expect(page.getByRole('link', { name: new RegExp(skill.name) })).toBeVisible()
    await page.getByRole('radio', { name: 'Historia', exact: true }).click()
    const history = page.getByRole('region', { name: 'Historia treningów', exact: true })
    await expect(history.getByRole('heading', { name: current.workoutPlanNameSnapshot, exact: true })).toHaveCount(2)
    await app.open('/workout-sessions/clarity/feedback')
    await app.setTheme(theme)
    await expect(page.getByRole('heading', { name: current.workoutPlanNameSnapshot, exact: true, level: 1 })).toBeVisible()
    const card = page.getByRole('article', { name: skill.name, exact: true })
    await expect(card.getByText('Cel', { exact: true })).toBeVisible()
    await expect(card.getByText('Ostatnio 5/5 · 1.11 · Tarcze', { exact: true })).toBeVisible()
    const focusGrid = card.locator('.feedback-rating-grid')
    await expect(focusGrid.getByText('ostatnio', { exact: true })).toBeVisible()
    await expect(focusGrid.getByRole('radio', { name: /^5 .*ostatnio$/ })).toHaveCount(1)
    const bars = await focusGrid.locator('.feedback-rating-bar').evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height))
    expect(bars).toEqual([32, 42, 52, 62, 72])
    for (const slot of await focusGrid.locator('.feedback-rating-slot').all()) {
      await expect(slot).toHaveCSS('height', '72px')
      expect((await slot.boundingBox())!.width).toBeGreaterThanOrEqual(44)
    }
    const correction = card.getByRole('complementary', { name: 'Notatka z 1.11 · na dziś', exact: true })
    await expect(correction.locator('dt')).toHaveText(['Błąd', 'Wskazówka'])
    await expect(correction.locator('dd')).toHaveText(['Opuszczam rękę.', 'Dotykam policzka.'])
    const rows = await correction.locator('dl > div').evaluateAll((elements) => elements.map((element) => {
      const { left, top } = element.getBoundingClientRect()
      return { left, top }
    }))
    expect(rows[0].left).toBe(rows[1].left)
    expect(rows[1].top).toBeGreaterThan(rows[0].top)
    const checks = card.getByRole('group', { name: 'Czy ten błąd dziś się powtarzał?', exact: true })
    const less = checks.getByRole('radio', { name: 'Rzadziej', exact: true })
    await less.check()
    await expect(less.locator('..')).toHaveCSS('height', '44px')
    await less.focus()
    await page.keyboard.press('ArrowRight')
    await expect(checks.getByRole('radio', { name: 'Tak samo', exact: true })).toBeChecked()
    await page.keyboard.press('ArrowRight')
    await expect(checks.getByRole('radio', { name: 'Nie sprawdzałem', exact: true })).toBeChecked()
    const rating = card.getByRole('radio', { name: /^3 / })
    const change = card.getByRole('button', { name: /Zmień$/ })
    await rating.check()
    await expect(change).toBeFocused()
    await expect(change).toHaveAttribute('aria-expanded', 'false')
    await expect(focusGrid).toBeHidden()
    await change.press('Enter')
    await expect(rating).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(change).toBeFocused()
    await change.press('Enter')
    const selected = card.getByRole('radio', { name: /^4 / })
    await expect(selected).toBeChecked()
    await expect(selected).toBeFocused()
    await expect(focusGrid.getByText('✓', { exact: true })).toHaveCount(0)
    const selectedTile = selected.locator('+ .feedback-rating-bar')
    const otherTile = rating.locator('+ .feedback-rating-bar')
    await expect(selectedTile).toHaveCSS('border-top-width', '2px')
    await expect(otherTile).toHaveCSS('border-top-width', '1px')
    await expect(otherTile).toHaveClass(/\bis-below\b/)
    await expect(selectedTile).not.toHaveCSS('background-color', await otherTile.evaluate((element) => getComputedStyle(element).backgroundColor))
    const level = card.getByText('Poziom 4:', { exact: true })
    await expect(level).toHaveCSS('white-space', 'nowrap')
    await expect(level.locator('..')).toHaveText('Poziom 4: Zwykle się udaje, błąd sam łapię i poprawiam.')
    await expect(level.locator('../..')).toHaveAttribute('aria-live', 'polite')
    await expect(card.locator('.feedback-rating-grid')).toHaveCSS('grid-template-columns', /^(\S+\s+){4}\S+$/)
    await expect(selected.locator('..')).toHaveCSS('outline-style', 'solid')
    await expect(page.getByRole('region', { name: 'Elementy do poprawy', exact: true }).getByText('1/2 ocenione', { exact: true })).toBeVisible()
    const skipped = page.getByRole('article', { name: 'Niski kop', exact: true })
    await expect(skipped.getByText('Pominięte w treningu', { exact: true })).toBeVisible()
    await expect(skipped.getByText('Ćwiczenie nie zostało wykonane, więc nie oceniasz go. Twoja średnia się nie zmienia.', { exact: true })).toBeVisible()
    await expect(skipped.getByRole('radio')).toHaveCount(0)
    const others = page.getByRole('button', { name: /^Pozostałe ćwiczenia/ })
    await expect(others).toHaveAttribute('aria-expanded', 'false')
    await others.click()
    const otherCard = page.getByRole('article', { name: 'Praca na nogach', exact: true })
    const otherScale = otherCard.getByRole('group', { name: 'Ocena wykonania: Praca na nogach', exact: true })
    await expect(otherScale.locator('legend')).toHaveClass('sr-only')
    const otherRating = otherCard.getByRole('radio', { name: /^4 / })
    await otherRating.check()
    await expect(otherRating).toBeChecked()
    await expect(otherCard.locator('.feedback-rating-grid').getByText('✓', { exact: true })).toHaveCount(0)
    await expect(otherCard.getByText('Poziom 4: Dobrze i powtarzalnie.')).toBeVisible()
    await expect(others).toHaveAccessibleName('Pozostałe ćwiczenia 1/1 ocenione')
    expect((await new AxeBuilder({ page }).analyze()).violations.filter(({ impact }) => impact && ['moderate', 'serious', 'critical'].includes(impact))).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('button', { name: 'Zapisz oceny', exact: true }).click()
    await expect(page).toHaveURL('/progress?tab=history')
    await expect.poll(async () => (await app.readSessions()).filter((entry) => entry.source === 'plan').find(({ id }) => id === current.id)?.focusRatings[0]).toMatchObject({
      assessment: 4, previousCorrectionCheck: 'notChecked', criterionSnapshot: skill.criterion,
    })
  })
}

test('truncates a saved assessment visually and retains the full accessible description at phone widths', async ({ app, page }, info) => {
  test.skip(info.project.name !== 'phone', 'Exercises the two summary phone widths')
  const longName = 'Lewy prosty i powrót do gardy po kombinacji na tarczach'
  const longProblem = 'Pod koniec długiej kombinacji opuszczam rękę i tracę pozycję do następnego ciosu. '.repeat(2).trim()
  await app.open('/workouts')
  await app.seedFocusSkill({ ...skill, openCorrection: { ...skill.openCorrection!, problem: longProblem } })
  await app.seedSession({ ...previous, focusRatings: [{ ...focus, assessment: 'unableToRate' }] })
  await app.seedSession({ ...current, focusRatings: [{ ...focus, skillNameSnapshot: longName, assessment: 4, previousCorrectionCheck: 'notChecked' }] })
  await app.open('/workout-sessions/clarity/feedback')
  const card = page.getByRole('article', { name: longName, exact: true })
  const change = card.getByRole('button', {
    name: `${longName} — Poziom 4 · Zwykle się udaje, błąd sam łapię i poprawiam. · Zmień`, exact: true,
  })
  const prefix = card.getByText('Poziom 4:', { exact: true })
  await expect(card.getByText(longProblem, { exact: true })).toBeHidden()
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await page.evaluate(() => document.fonts.ready)
    const shortened = change.getByText(/Poziom 4.*Zwykle/)
    await expect(shortened).toHaveCSS('text-overflow', 'ellipsis')
    expect(await shortened.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
    await change.click()
    const rating = card.getByRole('radio', { name: /^4 / })
    await expect(rating).toBeFocused()
    await expect(card.getByText(longProblem, { exact: true })).toBeVisible()
    const previousRating = card.getByText('Ostatnio Nie umiem ocenić · 1.11 · Tarcze', { exact: true })
    for (const value of [previousRating, prefix, page.getByText('Zapisano', { exact: true }).first(), page.getByText('Zapisano', { exact: true }).last()]) {
      await expect(value).toBeVisible()
      expect(await value.evaluate((element) => {
        const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
        const range = document.createRange()
        const rects: DOMRect[] = []
        for (let node = text.nextNode(); node; node = text.nextNode()) {
          if (!node.textContent?.trim()) continue
          range.selectNodeContents(node)
          rects.push(...range.getClientRects())
        }
        return rects.length > 0 && rects.every((rect) => rect.left >= 0 && rect.right <= innerWidth && rect.top === rects[0].top)
      })).toBe(true)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await rating.click()
    await expect(change).toBeFocused()
  }
})

test('keeps a saved assessment expanded until the previous correction is answered', async ({ app, page }) => {
  await app.open('/progress')
  await app.seedFocusSkill(skill)
  await expect(page.getByRole('link', { name: /Opuszczam rękę/ })).toBeVisible()
  await page.getByRole('radio', { name: 'Historia', exact: true }).click()
  const session = { ...current, focusRatings: [{ ...focus, assessment: 4 as const }] }
  await app.seedSession(session)
  const history = page.getByRole('region', { name: 'Historia treningów', exact: true })
  const feedbackPath = `/workout-sessions/${session.id}/feedback`
  await expect(history.locator(`a[href="${feedbackPath}"]`)).toHaveCount(1)
  await app.open(feedbackPath)
  const card = page.getByRole('article', { name: skill.name, exact: true })
  const change = card.getByRole('button', { name: /Zmień$/ })
  const question = card.getByRole('group', { name: 'Czy ten błąd dziś się powtarzał?', exact: true })
  await expect(question).toBeVisible()
  await expect(card.getByRole('radio', { name: /^4 / })).toBeChecked()
  await expect(change).toHaveCount(0)
  await question.getByRole('radio', { name: 'Nie sprawdzałem', exact: true }).check()
  await expect(change).toBeFocused()
  await expect(question).toBeHidden()
  await expect(card.getByRole('button', { name: 'Dodaj notatkę: błąd i wskazówka', exact: true })).toBeVisible()
})

test('opens and removes a correction note, keeping its earlier workout note', async ({ app, page }, info) => {
  await app.open('/workouts')
  await app.seedFocusSkill(skill)
  await app.seedSession(current)
  await app.open('/workout-sessions/clarity/feedback')
  const card = page.getByRole('article', { name: skill.name, exact: true })
  const addNote = card.getByRole('button', { name: 'Dodaj notatkę: błąd i wskazówka', exact: true })
  const note = card.getByRole('group', { name: 'Notatka', exact: true })
  const problem = note.getByRole('textbox', { name: 'Błąd', exact: true })
  const fix = note.getByRole('textbox', { name: 'Wskazówka', exact: true })
  const earlierNote = card.getByRole('complementary', { name: 'Notatka z 1.11 · na dziś', exact: true })

  for (const theme of ['dark', 'light'] as const) {
    await app.setTheme(theme)
    for (const width of [360, 390]) {
      if (info.project.name === 'phone') await page.setViewportSize({ width, height: 800 })
      await addNote.click()
      await expect(addNote).toHaveCount(0)
      await expect(note).toHaveAccessibleDescription('jeden błąd i jedna wskazówka')
      await expect(note.getByText('Notatka', { exact: true })).toHaveCSS('text-transform', 'none')
      await expect(note.getByText('jeden błąd i jedna wskazówka', { exact: true })).toBeVisible()
      await expect(problem).toBeFocused()
      await expect(problem).toBeEmpty()
      await expect(fix).toBeEmpty()
      await problem.fill('Po długiej serii opuszczam rękę i nie wracam do gardy.')
      await fix.fill('Kończę serię z rękawicą przy policzku.')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await expect(note.getByRole('button', { name: 'Usuń notatkę', exact: true })).toHaveCSS('text-decoration-line', 'none')
      await note.getByRole('button', { name: 'Usuń notatkę', exact: true }).click()
      await expect(note).toHaveCount(0)
      await expect(addNote).toBeFocused()
      await expect(addNote).toHaveAttribute('aria-expanded', 'false')
      await expect(earlierNote).toContainText('Opuszczam rękę.')
    }
  }
  await addNote.click()
  await expect(problem).toBeEmpty()
  await expect(fix).toBeEmpty()
})

test('saves a manual error and cue with the existing problem/fix fields', async ({ app, page }) => {
  await app.open('/workouts')
  await app.seedFocusSkill(skill)
  await app.open('/workout-sessions/new')
  await expect(page.getByRole('heading', { name: 'Trening spoza aplikacji', exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Boks', exact: true }).check()
  await page.getByRole('group', { name: 'Co było na treningu?', exact: true }).getByRole('checkbox', { name: /^Tarcze/ }).check()
  await page.getByRole('button', { name: '60 min', exact: true }).click()
  await selectRpe(page, 5)
  await page.getByRole('checkbox', { name: skill.name, exact: true }).check()
  const card = page.getByRole('article', { name: skill.name, exact: true })
  await card.getByRole('radio', { name: 'Tak samo', exact: true }).check()
  await card.getByRole('radio', { name: /^3 / }).check()
  await card.getByRole('button', { name: 'Dodaj notatkę: błąd i wskazówka', exact: true }).click()
  await card.getByRole('textbox', { name: 'Błąd', exact: true }).fill('Garda opada.')
  await card.getByRole('textbox', { name: 'Wskazówka', exact: true }).fill('Ręka do brody.')
  await page.getByRole('button', { name: 'Zapisz trening', exact: true }).click()
  await expect(page).toHaveURL('/progress?tab=history')
  await expect.poll(async () => (await app.readSessions()).filter((entry) => entry.source === 'manual')[0]?.focusRatings[0]).toMatchObject({
    assessment: 3, previousCorrectionCheck: 'same', correction: { problem: 'Garda opada.', fix: 'Ręka do brody.' },
  })
})

test('returns to the application entry and falls back to history for a direct link', async ({ app, page }) => {
  await app.open('/workouts')
  await app.seedFocusSkill(skill)
  await app.seedSession({ ...current, focusRatings: [{ ...focus, assessment: 3 }] })
  await app.open('/workout-sessions/clarity/feedback')
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
  await expect(page).toHaveURL('/progress?tab=history')
  await app.open('/progress/focus-skills/guard')
  await page.locator('a[href="/workout-sessions/clarity/feedback"]').click()
  await page.getByRole('button', { name: 'Wstecz', exact: true }).click()
  await expect(page).toHaveURL('/progress/focus-skills/guard')
})
