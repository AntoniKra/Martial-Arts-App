import { useId } from 'react'
import type { WeeklyLoadComparison, WeeklyWellbeingComparison } from '@/domain/weekly-summary/weeklyNorm'
import { formatWeeklyLoadComparison, formatWeeklyWellbeing, weeklyNormLabels as labels } from './weeklyNormLabels'

const badge = 'inline-block max-w-full border border-bd bg-elevated px-2 py-0.5 text-xs font-semibold text-ink'

export function WeeklyLoadBadge({ comparison }: { comparison: WeeklyLoadComparison }) {
  return <span className={badge}>{formatWeeklyLoadComparison(comparison)}</span>
}

export function WeeklyNorm({ load, consented, wellbeing }: {
  load: WeeklyLoadComparison; consented: boolean; wellbeing: WeeklyWellbeingComparison | null
}) {
  const titleId = useId()
  const lines = wellbeing ? formatWeeklyWellbeing(wellbeing) : null
  return <section aria-labelledby={titleId} className="space-y-2 border-t border-bd pt-3">
    <h3 id={titleId} className="font-display text-base font-semibold">{labels.title}</h3>
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <span>{labels.load}</span><WeeklyLoadBadge comparison={load} />
    </p>
    {lines?.worse && <p className="text-sm"><span className={badge}>{labels.worse}</span>{' '}{lines.worse}</p>}
    {lines?.typical && <p className="text-sm"><span className={badge}>{labels.typical}</span>{' · '}{lines.typical}</p>}
    <p className="text-xs text-muted">{labels.note(consented)}</p>
  </section>
}
