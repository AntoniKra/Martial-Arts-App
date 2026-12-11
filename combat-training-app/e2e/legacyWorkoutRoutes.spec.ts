import { test, expect } from './fixtures'

test.use({ screenshot: 'off' })

for (const route of ['preview', 'report']) {
  test(`handles the old workout ${route} URL as an unknown route`, async ({ app, page }) => {
    await app.open('/')
    const errors: string[] = []
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
    const notFound = page.getByRole('heading', { name: 'Nie ma takiej strony', exact: true })

    await page.goto('/workouts/old-plan/unknown')
    await expect(notFound).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Błąd ekranu', exact: true })).toHaveCount(0)

    await page.goto(`/workouts/old-plan/${route}`)
    await expect(notFound).toBeVisible()
    await expect(page.getByText('Fundament projektu', { exact: true })).toHaveCount(0)
    expect(errors.filter((message) => message.includes('No route matches'))).toEqual([])

    await page.getByRole('link', { name: 'Strona główna', exact: true }).click()
    await expect(page).toHaveURL('/')
  })
}
