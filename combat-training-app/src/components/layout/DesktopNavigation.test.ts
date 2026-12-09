import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { expect, it } from 'vitest'
import { DesktopNavigation } from './DesktopNavigation'

it('shows the brand mark and the app name above the navigation links', () => {
  const router = createMemoryRouter([{ path: '/', element: createElement(DesktopNavigation) }])
  const html = renderToStaticMarkup(createElement(RouterProvider, { router }))
  expect(html).toMatch(/<nav aria-label="Główna nawigacja"[^>]*><p[^>]*><svg[^>]*aria-hidden="true"[^>]*>.*<\/svg>Combat Training<\/p><p[^>]*>Nawigacja<\/p>/)
})
