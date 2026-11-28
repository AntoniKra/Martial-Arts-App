import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { expect, it } from 'vitest'
import { RouteScreenHeader, ScreenHeader } from './ScreenHeader'

it('renders one visible heading and no back button on a main tab', () => {
  const html = renderToStaticMarkup(createElement(ScreenHeader, {
    layout: 'expanded', titleSize: 'large', title: 'Postęp', subtitle: '23–29 listopada',
  }))
  expect(html).toContain('screen-header-expanded has-large-title')
  expect(html.match(/<h1/g)).toHaveLength(1)
  expect(html).toContain('Postęp</h1>')
  expect(html).toContain('23–29 listopada')
  expect(html).not.toContain('<button')
})

it('places the eyebrow, title and action inside the expanded header', () => {
  const html = renderToStaticMarkup(createElement(ScreenHeader, {
    layout: 'expanded', title: 'Szybki stoper', eyebrow: 'Trening ukończony',
    action: createElement('span', null, 'Zapisano'), onBack: () => {},
  }))
  expect(html).toContain('screen-header-expanded has-back')
  expect(html.match(/<h1/g)).toHaveLength(1)
  expect(html).toMatch(/<header\b.*Wstecz.*Trening ukończony.*Szybki stoper<\/h1>.*Zapisano.*<\/header>/)
})

it('renders the route header with a disabled named 44px back chevron while saving', () => {
  const router = createMemoryRouter([{ path: '/', element: createElement(RouteScreenHeader, {
    title: 'Trening spoza aplikacji', fallback: '/', disabled: true,
  }) }])
  const html = renderToStaticMarkup(createElement(RouterProvider, { router }))
  expect(html).toContain('screen-header-compact has-back')
  expect(html).toMatch(/<button\b[^>]*aria-label="Wstecz"[^>]*disabled=""/)
  expect(html).toContain('size-11')
  expect(html).toContain('d="m15 18-6-6 6-6"')
  expect(html.match(/<h1/g)).toHaveLength(1)
  expect(html).toContain('Trening spoza aplikacji</h1>')
})

it('keeps the heading level, id and programmatic focus of an embedded form', () => {
  const html = renderToStaticMarkup(createElement(ScreenHeader, {
    title: 'Ćwiczenie', headingId: 'exercise', headingLevel: 2, headingRef: { current: null },
  }))
  expect(html).not.toContain('<h1')
  expect(html).toMatch(/<h2 id="exercise" tabindex="-1"[^>]*>Ćwiczenie<\/h2>/)
})
