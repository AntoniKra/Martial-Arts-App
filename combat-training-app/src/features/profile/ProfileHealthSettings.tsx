import { useState } from 'react'
import { Link } from 'react-router-dom'
import { routes } from '@/app/routes'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { hasValidHealthConsent } from '@/domain/profile/bodyWeight'
import { hasWellbeingConsent } from '@/domain/wellbeing/wellbeingConsent'
import { wellbeingLabels } from '@/features/wellbeing/wellbeingLabels'
import { ProfileConfirmDialog } from './ProfileConfirmDialog'
import { ProfileDataState } from './ProfileDataState'
import { ProfileSettingsSection } from './ProfileSettingsSection'
import { WeightWithdrawalDialog } from './WeightWithdrawalDialog'
import { profileDataUnavailable } from './profileDataUnavailable'
import { profileDateLabel, profileLabels } from './profileLabels'
import { profileSettingsLabels as labels } from './profileSettingsLabels'

function ConsentStatus({ active, grantedAt }: { active: boolean; grantedAt?: string }) {
  return <>
    <span className="profile-status" data-state={active ? 'saved' : 'off'}>
      <span aria-hidden="true">{active ? '✓' : '–'}</span>{active ? labels.enabled : labels.disabled}
    </span>
    {grantedAt && <p className="profile-consent-date text-sm text-muted">{labels.consentGranted(profileDateLabel(grantedAt, true))}</p>}
  </>
}

export function ProfileHealthSettings() {
  const { profile, bodyWeights, retryProfile, wellbeingRepository } = useWorkoutData()
  const [dialog, setDialog] = useState<'weight' | 'wellbeing' | null>(null)
  const athlete = profile.items[0]
  const weightActive = hasValidHealthConsent(athlete)
  const wellbeingActive = hasWellbeingConsent(athlete)
  const legacy = !wellbeingActive && athlete?.wellbeingConsent != null
  const unavailable = profileDataUnavailable(profile)
  const close = () => setDialog(null)
  const pending = profile.hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>
  return <ProfileSettingsSection title={labels.health} icon="health">
    {unavailable ? <ProfileDataState state={unavailable} retry={retryProfile} /> : <>
      <section id="profile-weight-consent" aria-label={profileLabels.weight} className="profile-consent">
        <div className="profile-consent-heading">
          <h3>{profileLabels.weight}</h3>
          <ConsentStatus active={weightActive} grantedAt={weightActive ? athlete?.healthDataConsent?.grantedAt : undefined} />
        </div>
        <p className="text-sm leading-relaxed text-muted">{labels.weightPurpose}</p>
        {weightActive
          ? <button type="button" className={getButtonClassName({ variant: 'danger', disabled: !bodyWeights.complete })}
            disabled={!bodyWeights.complete} onClick={() => setDialog('weight')}>{profileLabels.withdraw}</button>
          : <Link to={routes.profileConsent} className={getButtonClassName({ variant: 'secondary' })}>{profileLabels.enable}</Link>}
      </section>
      <section id="profile-wellbeing-consent" aria-label={wellbeingLabels.title} className="profile-consent">
        <div className="profile-consent-heading">
          <h3>{wellbeingLabels.title}</h3>
          <ConsentStatus active={wellbeingActive} grantedAt={wellbeingActive ? athlete?.wellbeingConsent?.grantedAt : undefined} />
        </div>
        <p className="text-sm leading-relaxed text-muted">{labels.wellbeingPurpose}</p>
        {athlete?.wellbeingWithdrawal?.pending && <p role="status" className="text-sm text-muted">{wellbeingLabels.withdrawalPending}</p>}
        {legacy && <p className="text-sm text-muted">{wellbeingLabels.legacyConsent}</p>}
        {wellbeingActive || legacy
          ? <button type="button" className={getButtonClassName({ variant: 'danger' })}
            onClick={() => setDialog('wellbeing')}>{legacy ? wellbeingLabels.withdrawLegacy : profileLabels.withdraw}</button>
          : <Link to={routes.wellbeingConsent} className={getButtonClassName({ variant: 'secondary' })}>{wellbeingLabels.enable}</Link>}
        {pending}
      </section>
    </>}
    {unavailable && pending}
    {dialog === 'weight' && <WeightWithdrawalDialog onClose={close} />}
    {dialog === 'wellbeing' && <ProfileConfirmDialog title={wellbeingLabels.withdrawTitle}
      description={wellbeingLabels.withdrawDescription} confirm={wellbeingLabels.withdrawConfirm}
      onClose={close} onConfirm={async () => {
        if (!navigator.onLine) throw new Error('Offline')
        await wellbeingRepository.withdrawConsent()
      }} failureMessage={() => navigator.onLine ? wellbeingLabels.withdrawalFailed : wellbeingLabels.onlineRequired} />}
  </ProfileSettingsSection>
}
