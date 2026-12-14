import { Link } from 'react-router-dom'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { WELLBEING_FIELDS } from '@/domain/wellbeing/wellbeing'
import { hasWellbeingConsent } from '@/domain/wellbeing/wellbeingConsent'
import { WellbeingDataState } from '@/features/wellbeing/WellbeingDataState'
import { wellbeingLabels as labels, wellbeingQuestions } from '@/features/wellbeing/wellbeingLabels'
import { wellbeingHomeSearch } from '@/features/wellbeing/wellbeingHomeRoute'
import { ProfileCardTitle } from './ProfileIcon'
import { profileDateLabel } from './profileLabels'
import { profileWellbeingConsentSettingsRoute } from './profileRoutes'
import { profileSettingsLabels as settings } from './profileSettingsLabels'

export function ProfileWellbeingCard({ today }: { today: string }) {
  const { profile, wellbeing, retryProfile, retryWellbeing } = useWorkoutData()
  const athlete = profile.items[0]
  const active = hasWellbeingConsent(athlete)
  const withdrawing = athlete?.wellbeingWithdrawal?.pending
  const authorized = profile.status === 'ready' && !profile.invalidDocumentIds.length
  const readable = wellbeing.status === 'ready' && !wellbeing.invalidDocumentIds.length
  const entry = readable && !withdrawing && active ? wellbeing.items.find((item) => item.date === today) : undefined
  const state = !active ? 'off' : entry ? 'saved' : 'missing'
  const pending = active && wellbeing.pendingIds.has(today)
  const showSummary = authorized && !withdrawing && (!active || readable)
  return <section aria-label={labels.title} className="profile-card profile-card-body profile-wellbeing">
    <div className="profile-card-heading">
      <h2><ProfileCardTitle icon="wellbeing">{labels.title}</ProfileCardTitle></h2>
      {showSummary && <span className="profile-status" data-state={pending ? 'missing' : state}>
        <span aria-hidden="true">{!active ? '–' : entry && !pending ? '✓' : '○'}</span>
        {pending ? workoutDataLabels.pending : !active ? settings.disabled : entry ? labels.savedBadge : labels.noData}
      </span>}
    </div>
    {!authorized ? <WellbeingDataState loading={profile.status === 'loading'} retry={retryProfile} />
      : withdrawing ? <p role="status" className="text-sm text-muted">{labels.withdrawalPending}</p>
      : active && !readable ? <WellbeingDataState loading={wellbeing.status === 'loading'} retry={retryWellbeing} />
      : <>
        <p className="profile-wellbeing-title font-semibold">{!active ? labels.disabledConsent : entry ? settings.wellbeingToday : settings.wellbeingMissing}</p>
        <p className="profile-wellbeing-description text-muted">{!active ? labels.profileDisabledHint : entry
          ? labels.profileSavedHint(profileDateLabel(today)) : labels.profileMissingHint}</p>
        {entry && <dl className="profile-wellbeing-metrics">
          {WELLBEING_FIELDS.map((field) => <div key={field}>
            <dt>{field === 'energy' ? labels.profileEnergyShort : wellbeingQuestions[field].name}</dt><dd>{entry[field]}/5</dd>
          </div>)}
        </dl>}
        <Link className="profile-wide-action" to={active ? `/${wellbeingHomeSearch}` : profileWellbeingConsentSettingsRoute}>
          {active ? entry ? labels.profileEdit : labels.profileAdd : labels.profileEnable}
          <span aria-hidden="true">→</span>
        </Link>
      </>}
  </section>
}
