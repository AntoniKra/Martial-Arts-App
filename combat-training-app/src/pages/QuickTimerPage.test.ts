// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { expect, it, vi } from 'vitest'

import { WorkoutDataContext, type WorkoutData } from '@/application/workoutDataContext'
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext'
import { Component as QuickTimerPage } from './QuickTimerPage'

function renderStartButton(sessionsStatus: 'loading' | 'ready') {
  const auth = { state: { status: 'ready', session: { uid: 'athlete-1', emailVerified: true } } } as unknown as AuthContextValue
  const data = {
    sessions: { status: sessionsStatus, items: [], pendingIds: new Set(), hasPendingWrites: false, fromCache: true, invalidDocumentIds: [] },
    accountSettings: {
      settings: { themeMode: 'system', preparationSeconds: 10, endWarnings: { roundSeconds: 10, restSeconds: 10 }, defaultDisciplineKey: null },
      status: 'ready', hasPendingWrites: false, updateSettings: vi.fn(),
    },
  } as unknown as WorkoutData
  const router = createMemoryRouter([{ path: '/quick-timer', Component: QuickTimerPage }], { initialEntries: ['/quick-timer'] })
  const html = renderToStaticMarkup(createElement(AuthContext.Provider, { value: auth },
    createElement(WorkoutDataContext.Provider, { value: data }, createElement(RouterProvider, { router }))))
  const button = html.match(/<button[^>]*type="submit"[^>]*>/)?.[0]
  if (!button) throw new Error('Expected the start button')
  return button
}

it('waits for the first sessions snapshot, which sets the default discipline and category, before starting', () => {
  expect(renderStartButton('loading')).toMatch(/\bdisabled=""/)
  expect(renderStartButton('ready')).not.toMatch(/\bdisabled=""/)
})
