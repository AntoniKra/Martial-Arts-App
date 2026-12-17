import { Link } from 'react-router-dom'
import { routes } from '@/app/routes'
import type { HomeRecentSession } from '../types/homeView.types'
import { homeLabels as labels } from '../homeLabels'
import { workoutPlayerLabels } from '@/features/workout-player/workoutPlayerLabels'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { ChevronRightIcon } from '@/components/icons/ChevronRightIcon'

export function RecentSessionCard({ session }: { session: HomeRecentSession }) {
  const path = session.editPath ?? routes.workoutReport(session.id)
  return <section aria-label={labels.last} className="home-recent-session">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <h2>{labels.last}: {session.dateLabelPl}</h2>
        <Link to={routes.progressHistory} className="-my-3.5 inline-flex min-h-touch items-center gap-0.5 text-[11px] font-bold text-crimson-ink">{labels.history}<ChevronRightIcon className="size-3.5 shrink-0" /></Link>
      </div>
      {/* Mockup A: one bold summary line; 14 px padding widens a 16 px line to 44 px without growing the card. */}
      <Link to={path} state={session.isManual ? { returnTo: routes.home } : undefined} className="-my-3.5 block py-3.5">
        <div className="break-words text-xs font-bold tabular-nums"><h3 className="inline">{session.name}</h3> · <span className="whitespace-nowrap">{session.durationLabelPl}</span>{session.rpe !== null && <> · <span className="rpe-badge">RPE {session.rpe}</span></>}</div>
      </Link>
      {session.hasPendingWrites && <p role="status" className="text-xs text-muted">{workoutDataLabels.pending}</p>}
    </div>
    <span className={`home-session-status ${session.status === 'completed' ? 'is-done' : 'is-partial'}`}>{workoutPlayerLabels.sessionStatus[session.status]}</span>
  </section>
}
