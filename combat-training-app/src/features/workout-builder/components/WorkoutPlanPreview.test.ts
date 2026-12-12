import { createElement, createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { createInitialWorkoutBuilderState } from '../state/workoutBuilder.reducer'
import { WorkoutPlanPreview } from './WorkoutPlanPreview'

vi.mock('@/application/workoutDataContext', () => ({
  useWorkoutData: () => ({ focusSkills: { items: [] } }),
}))

it('mounts the live region before saving and keeps it outside the busy actions', () => {
  for (const status of ['idle', 'saving'] as const) {
    const html = renderToStaticMarkup(createElement(WorkoutPlanPreview, {
      state: createInitialWorkoutBuilderState(),
      displayPlanName: 'Plan A',
      saveState: { status },
      saveErrorRef: createRef<HTMLDivElement>(),
      onBack: () => {},
      onSave: () => {},
    }))
    expect(html).toContain(`<span role="status" class="sr-only"></span><section aria-labelledby="workout-preview-actions-heading" aria-busy="${status === 'saving'}"`)
    expect(html.match(/role="status"/g)).toHaveLength(1)
  }
})
