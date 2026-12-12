import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import type { CollectionState } from '@/application/useRepositoryCollection'
import { WorkoutGongProvider } from '@/app/WorkoutGongProvider'
import type { WorkoutSession } from '@/domain/workout-session/workoutSession.types'
import { workoutFeedbackLabels as labels } from '@/features/workout-feedback/workoutFeedbackLabels'
import { workoutSession } from '@/test/workoutSessionBuilders'
import { Component } from './WorkoutFeedbackPage'

const { useWorkoutData } = vi.hoisted(() => ({ useWorkoutData: vi.fn() }))
vi.mock('@/application/workoutDataContext', () => ({ useWorkoutData }))
vi.mock('@/features/auth/authContext', () => ({ useAuth: () => ({ state: { status: 'ready', session: { uid: 'athlete' } } }) }))

const target = workoutSession({ rpe: 5 })
const empty = { status: 'ready', items: [], pendingIds: new Set<string>(), hasPendingWrites: false,
  fromCache: false, invalidDocumentIds: [] } satisfies CollectionState<WorkoutSession>

function renderSessions(snapshot: Partial<CollectionState<WorkoutSession>>) {
  useWorkoutData.mockReturnValue({ sessions: { ...empty, ...snapshot }, plans: empty, focusSkills: empty })
  const router = createMemoryRouter([{
    path: '/workout-sessions/:sessionId/feedback',
    element: createElement(WorkoutGongProvider, null, createElement(Component)),
  }], { initialEntries: [`/workout-sessions/${target.id}/feedback`] })
  return renderToStaticMarkup(createElement(RouterProvider, { router }))
}

afterEach(() => vi.unstubAllGlobals())

it.each([
  { name: 'empty cache', items: [] },
  { name: 'partial cache', items: [workoutSession({ id: 'other' })] },
])('waits for the server when the session is missing from $name', ({ items }) => {
  const html = renderSessions({ items, fromCache: true, complete: false })
  expect(html).toContain(labels.loading)
  expect(html).not.toContain(labels.unavailable)
  expect(renderSessions({ items: [target] })).toContain(target.workoutPlanNameSnapshot)
})

it('shows unavailable once a server snapshot confirms the session is missing', () => {
  expect(renderSessions({ complete: true })).toContain(labels.unavailable)
})

it('shows unavailable offline when the session is missing from cache', () => {
  vi.stubGlobal('navigator', { onLine: false })
  expect(renderSessions({ fromCache: true })).toContain(labels.unavailable)
})

it.each([target, { ...target, source: 'quickTimer' as const, category: 'bag' as const, completion: { completed: 1, planned: 1, unit: 'round' as const } }])('shows an offline $source session and one dedicated save status', (session) => {
  vi.stubGlobal('navigator', { onLine: false })
  const html = renderSessions({ items: [session], fromCache: true, hasPendingWrites: true, pendingIds: new Set([session.id]) })
  expect(html).not.toContain(labels.unavailable)
  expect(html).toContain(workoutDataLabels.pending)
  expect(html.match(/<span role="status" class="sr-only"><\/span>/g)).toHaveLength(1)
  expect(html).not.toContain('role="status" class="feedback-badge')
})
