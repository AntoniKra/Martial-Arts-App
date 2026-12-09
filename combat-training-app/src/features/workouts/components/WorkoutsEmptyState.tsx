import type { ReactNode } from 'react'

import { workoutPlanLabels } from '@/features/workouts/workoutPlanLabels'
import { workoutsFilterLabels } from '@/features/workouts/workoutsFilterLabels'

export type WorkoutsEmptyStateVariant = 'no-plans' | 'no-results'

interface WorkoutsEmptyStateProps {
  variant: WorkoutsEmptyStateVariant
  action?: ReactNode
}

const emptyStateCopy: Record<
  WorkoutsEmptyStateVariant,
  { title: string; description: string }
> = {
  'no-plans': {
    title: workoutPlanLabels.emptyTitle,
    description: workoutPlanLabels.emptyDescription,
  },
  'no-results': {
    title: workoutsFilterLabels.noResultsTitle,
    description: workoutsFilterLabels.noResultsDescription,
  },
}

export function WorkoutsEmptyState({ variant, action }: WorkoutsEmptyStateProps) {
  const copy = emptyStateCopy[variant]
  const isFilterEmpty = variant === 'no-results'

  return (
    <div
      {...(isFilterEmpty ? { role: 'status', 'aria-live': 'polite' as const } : {})}
      className="flex flex-col items-center border border-bd bg-surface px-6 py-12 text-center"
    >
      <h3 className="font-display text-[15px] font-semibold text-ink">{copy.title}</h3>
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted">{copy.description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}
