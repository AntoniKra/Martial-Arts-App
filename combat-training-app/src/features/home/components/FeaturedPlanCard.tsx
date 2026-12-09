import { Link } from 'react-router-dom'

import { routes } from '@/app/routes'
import { DisciplineBadge } from '@/components/domain/DisciplineBadge'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { RedAccent } from '@/components/ui/RedAccent'
import { HomeSectionLabel } from '@/features/home/components/HomeSectionLabel'
import { homeLabels } from '@/features/home/homeLabels'
import type { HomeFeaturedPlan } from '@/features/home/types/homeView.types'
import { blockCountNoun } from '@/domain/workout/workoutCountLabels'
import { workoutPlanLabels } from '@/features/workouts/workoutPlanLabels'

interface FeaturedPlanCardProps {
  plan: HomeFeaturedPlan
}

const statItems = [
  {
    key: 'blocks',
    label: homeLabels.featuredStats.blocks,
    value: (plan: HomeFeaturedPlan) => `${plan.blockCount} ${blockCountNoun(plan.blockCount)}`,
  },
  {
    key: 'exercises',
    label: homeLabels.featuredStats.exercises,
    value: (plan: HomeFeaturedPlan) => plan.exerciseCount,
  },
  {
    key: 'rounds',
    label: homeLabels.featuredStats.rounds,
    value: (plan: HomeFeaturedPlan) => plan.roundCount,
  },
  {
    key: 'duration',
    label: homeLabels.featuredStats.duration,
    value: (plan: HomeFeaturedPlan) => plan.estimatedDurationLabelPl,
  },
] as const

export function FeaturedPlanCard({ plan }: FeaturedPlanCardProps) {
  return (
    <section aria-labelledby="home-featured-plan-heading">
      <HomeSectionLabel className="mb-3 block">{homeLabels.activePlan}</HomeSectionLabel>
      <div className="overflow-hidden border border-bd bg-surface">
        <div className="px-4 pt-4 pb-1">
          <DisciplineBadge disciplineKey={plan.disciplineKey} />
          <h2
            id="home-featured-plan-heading"
            className="mt-1 font-display text-[20px] font-bold leading-snug text-ink"
          >
            {plan.name}
          </h2>
          <p className="mt-1 text-[12px] leading-snug text-muted">{plan.goal}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 pb-3 sm:grid-cols-4">
            {statItems.map((item) => (
              <div key={item.key} className="min-w-0">
                <dt className="font-display text-[10px] uppercase tracking-[0.06em] text-muted">
                  {item.label}
                </dt>
                <dd className="whitespace-nowrap font-display text-[18px] font-bold tabular-nums text-ink">
                  {item.value(plan)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <RedAccent />
        <Link
          to={routes.workoutDetails(plan.id)}
          className={getButtonClassName({
            variant: 'primary',
            size: 'lg',
            className: 'w-full rounded-none uppercase tracking-[0.1em]',
          })}
        >
          {workoutPlanLabels.view}
        </Link>
      </div>
    </section>
  )
}
