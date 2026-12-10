import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The diamond rises above the bar; its 4 px ring is a box-shadow outside the rotated box.
const diamondRing = 4
const minimumGap = 8

async function lowestControlGap(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  return page.evaluate((ring) => {
    const diamond = document.querySelector('.new-workout-diamond')!.getBoundingClientRect()
    const controls = [...document.querySelectorAll('main button, main a[href]')]
      .map((element) => element.getBoundingClientRect())
      .filter((box) => box.height > 0 && box.right > diamond.left && box.left < diamond.right)
    const lowest = Math.max(...controls.map((box) => box.bottom))
    return diamond.top - ring - lowest
  }, diamondRing)
}

test('keeps the last control above the navigation diamond at the end of the builder and the manual entry', async ({ app, page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 768, 'From 768 px the bottom navigation is hidden.')
  await app.open('/workouts/new')
  await expect(page.getByRole('button', { name: 'Dalej', exact: true })).toBeVisible()
  await expect.poll(() => lowestControlGap(page)).toBeGreaterThanOrEqual(minimumGap)
  await app.open('/workout-sessions/new')
  await expect(page.getByRole('button', { name: 'Zapisz trening', exact: true })).toBeVisible()
  await expect.poll(() => lowestControlGap(page)).toBeGreaterThanOrEqual(minimumGap)
})
