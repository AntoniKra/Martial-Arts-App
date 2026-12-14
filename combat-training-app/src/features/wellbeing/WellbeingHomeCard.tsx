import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { routes } from '@/app/routes'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { HomeQuickLinkContent } from '@/features/home/components/HomeQuickLinkContent'
import { homeLabels } from '@/features/home/homeLabels'
import { useProfileToday } from '@/features/profile/useProfileToday'
import { wellbeingDismissalStorage } from '@/infrastructure/storage/wellbeingDismissalStorage'
import { WellbeingForm } from './WellbeingForm'
import { WellbeingDataState } from './WellbeingDataState'
import { wellbeingLabels as labels } from './wellbeingLabels'
import { wellbeingHomeSearch } from './wellbeingHomeRoute'

export function WellbeingHomeCard({ uid }: { uid: string }) {
  const today = useProfileToday()
  const { search, key } = useLocation()
  const navigate = useNavigate()
  const fromProfile = search === wellbeingHomeSearch
  return <DailyCard key={fromProfile ? `${today}-${key}` : today} uid={uid} today={today}
    onClose={fromProfile ? () => { void navigate(routes.home, { replace: true }) } : undefined} />
}
function DailyCard({ uid, today, onClose }: { uid: string; today: string; onClose?: () => void }) {
  const { profile, wellbeing, wellbeingRepository, retryWellbeing } = useWorkoutData()
  const [dismissed, setDismissed] = useState(() => wellbeingDismissalStorage(uid).dismissed(today))
  const [expanded, setExpanded] = useState(Boolean(onClose))
  const panelId = useId()
  const heading = useRef<HTMLButtonElement>(null)
  const entry = wellbeing.items.find((item) => item.date === today)
  const withdrawalPending = profile.items[0]?.wellbeingWithdrawal?.pending
  const direct = Boolean(onClose)
  useEffect(() => {
    if (direct) heading.current?.focus()
  }, [direct])
  if (!direct && entry && wellbeing.status !== 'error' && !withdrawalPending) return wellbeing.pendingIds.has(today) ? <p role="status" className="text-sm text-muted">{labels.title}: {workoutDataLabels.pending}</p> : null
  if (!direct && dismissed) return null
  return <section aria-label={homeLabels.wellbeing}>
    <h2>
      <button ref={heading} type="button" className="quick-link-row-5a wellbeing-home-toggle" aria-expanded={expanded} aria-controls={panelId}
        onClick={() => setExpanded(!expanded)}>
        <HomeQuickLinkContent icon="heart" title={homeLabels.wellbeing} subtitle={homeLabels.wellbeingHint} />
      </button>
    </h2>
    <div id={panelId} hidden={!expanded} className="mt-2 border border-bd bg-surface p-4 has-[>.wellbeing-form-body]:p-3.5">
      {withdrawalPending ? <p role="status" className="text-sm text-muted">{labels.withdrawalPending}</p> : wellbeing.status !== 'ready' || wellbeing.invalidDocumentIds.length ? <WellbeingDataState loading={wellbeing.status === 'loading'} retry={retryWellbeing} /> :
        <WellbeingForm date={today} entry={direct ? entry : undefined} onSave={(value) => wellbeingRepository.save(value)} onClose={onClose}
          onSkip={direct && entry ? undefined : () => {
            wellbeingDismissalStorage(uid).dismiss(today)
            setDismissed(true)
            onClose?.()
          }} />}
    </div>
  </section>
}
