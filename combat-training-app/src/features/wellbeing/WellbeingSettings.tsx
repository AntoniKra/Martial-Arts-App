import { Switch } from '@/components/ui/Switch'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { routes } from '@/app/routes'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { hasWellbeingConsent } from '@/domain/wellbeing/wellbeingConsent'
import { ProfileConfirmDialog } from '@/features/profile/ProfileConfirmDialog'
import { WellbeingForm } from './WellbeingForm'
import { WellbeingDataState } from './WellbeingDataState'
import { wellbeingLabels as labels } from './wellbeingLabels'
import { ProfileDisclosure } from '@/features/profile/ProfileDisclosure'
import { profileSettingsLabels } from '@/features/profile/profileSettingsLabels'

export function WellbeingSettings({ today, open, onToggle }: { today: string; open: boolean; onToggle: () => void }) {
  const { profile, wellbeing, wellbeingRepository, retryProfile, retryWellbeing } = useWorkoutData()
  const [withdrawing, setWithdrawing] = useState(false), [editing, setEditing] = useState(false)
  const athlete = profile.items[0]
  const active = hasWellbeingConsent(athlete), entry = wellbeing.items.find((item) => item.date === today)
  const legacyConsent = !active && athlete?.wellbeingConsent != null
  const unavailable = profile.status !== 'ready' || profile.invalidDocumentIds.length > 0
  const withdrawalPending = athlete?.wellbeingWithdrawal?.pending
  const summary = unavailable ? labels.loading : withdrawalPending ? labels.withdrawalPending
    : legacyConsent ? labels.legacyConsent : !active ? profileSettingsLabels.noWellbeingConsent
      : entry ? profileSettingsLabels.wellbeingToday : profileSettingsLabels.wellbeingMissing
  return <ProfileDisclosure id="profile-wellbeing" title={labels.title} summary={summary} open={open} onToggle={onToggle}>
    {unavailable ? <WellbeingDataState loading={profile.status === 'loading'} retry={retryProfile} /> : active ? <>
      <Switch checked aria-label={labels.enabled} onChange={() => setWithdrawing(true)}>{labels.enabled}</Switch>
      {profile.hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
      {withdrawalPending ? <p role="status" className="text-sm text-muted">{labels.withdrawalPending}</p> : wellbeing.status !== 'ready' || wellbeing.invalidDocumentIds.length ? <WellbeingDataState loading={wellbeing.status === 'loading'} retry={retryWellbeing} /> : entry && <>
        <button type="button" className={getButtonClassName({ variant: 'secondary' })} onClick={() => setEditing(true)}>{labels.edit}</button>
        {editing && <WellbeingForm key={today} date={today} entry={entry} onSave={(value) => wellbeingRepository.save(value)} onClose={() => setEditing(false)} />}
        {wellbeing.pendingIds.has(today) && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
      </>}
    </> : legacyConsent ? <>
      {withdrawalPending && <p role="status" className="text-sm text-muted">{labels.withdrawalPending}</p>}
      <button type="button" className={getButtonClassName({ variant: 'secondary' })} onClick={() => setWithdrawing(true)}>{labels.withdrawLegacy}</button>
    </> : <><p className="text-sm leading-relaxed text-muted">{labels.intro}</p><Link to={routes.wellbeingConsent} className={getButtonClassName({ variant: 'secondary' })}>{labels.enable}</Link></>}
    {withdrawing && <ProfileConfirmDialog title={labels.withdrawTitle} description={labels.withdrawDescription} confirm={labels.withdrawConfirm}
      onClose={() => setWithdrawing(false)} onConfirm={async () => {
        if (!navigator.onLine) throw new Error('Offline')
        await wellbeingRepository.withdrawConsent()
      }} failureMessage={() => navigator.onLine ? labels.withdrawalFailed : labels.onlineRequired} />}
  </ProfileDisclosure>
}
