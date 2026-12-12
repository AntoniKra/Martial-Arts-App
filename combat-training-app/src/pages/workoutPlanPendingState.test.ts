import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { expect, it, vi } from 'vitest'

import { WorkoutDataContext, type WorkoutData } from '@/application/workoutDataContext'
import { routes } from '@/app/routes'
import { block, continuousExercise, workoutPlan } from '@/test/workoutBuilders'
import { Component as WeekPlanPage } from './WeekPlanPage'
import { Component as WorkoutDetailsPage } from './WorkoutDetailsPage'

const plan = workoutPlan([block('technique', [continuousExercise('exercise', 60)])])
const otherPlan = { ...plan, id: 'plan-2', nameSnapshot: 'Inny plan' }
const pendingLabel = 'Czeka na wysłanie'
const hiddenSaveStatus = '<span role="status" class="sr-only"></span>'
const emptyCollection = {
  status: 'ready' as const,
  items: [],
  pendingIds: new Set<string>(),
  hasPendingWrites: false,
  fromCache: false,
  invalidDocumentIds: [],
}

function renderPage(Page: ComponentType, path: string, entry: string, pendingIds: ReadonlySet<string>) {
  const data: Pick<WorkoutData, 'currentWeek' | 'weekPlans' | 'plans' | 'focusSkills' | 'sessions' | 'retry'> = {
    currentWeek: '2026-12-07',
    weekPlans: { ...emptyCollection, rangeStart: '2026-12-07', complete: true },
    plans: { ...emptyCollection, items: [plan, otherPlan], pendingIds,
      hasPendingWrites: pendingIds.size > 0, fromCache: pendingIds.size > 0 },
    focusSkills: emptyCollection,
    sessions: emptyCollection,
    retry: vi.fn(),
  }
  const router = createMemoryRouter([{ path, Component: Page }], { initialEntries: [entry] })
  return renderToStaticMarkup(createElement(WorkoutDataContext.Provider, { value: data as WorkoutData },
    createElement(RouterProvider, { router })))
}

it('marks only the plan with a pending write in My Plans and clears the label after sync', () => {
  const renderList = (pendingIds: ReadonlySet<string>) => renderPage(WeekPlanPage, routes.plan, routes.workouts, pendingIds)
  const pendingList = renderList(new Set([plan.id]))
  expect(pendingList).toContain(hiddenSaveStatus)
  const cards = pendingList.match(/<article\b[^>]*>[\s\S]*?<\/article>/g) ?? []
  expect(cards).toHaveLength(2)
  expect(cards.find((card) => card.includes(plan.nameSnapshot))).toContain(pendingLabel)
  expect(cards.find((card) => card.includes(otherPlan.nameSnapshot))).not.toContain(pendingLabel)

  const syncedList = renderList(new Set())
  expect(syncedList).toContain(plan.nameSnapshot)
  expect(syncedList).not.toContain(pendingLabel)
})

it('shows the pending label in details only until the displayed plan syncs', () => {
  const renderDetails = (pendingIds: ReadonlySet<string>) =>
    renderPage(WorkoutDetailsPage, '/workouts/:workoutId', routes.workoutDetails(plan.id), pendingIds)
  const pendingDetails = renderDetails(new Set([plan.id, otherPlan.id]))
  expect(pendingDetails).toContain(hiddenSaveStatus)
  expect(pendingDetails).toContain(pendingLabel)

  const syncedDetails = renderDetails(new Set([otherPlan.id]))
  expect(syncedDetails).toContain(plan.nameSnapshot)
  expect(syncedDetails).not.toContain(pendingLabel)
})
