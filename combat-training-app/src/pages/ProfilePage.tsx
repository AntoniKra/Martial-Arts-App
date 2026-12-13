import { ScreenHeader } from '@/components/ScreenHeader'
import { AccountDataSection } from '@/features/account/AccountDataSection'
import { Link } from 'react-router-dom'
import { routes } from '@/app/routes'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { hasValidHealthConsent } from '@/domain/profile/bodyWeight'
import { BodyWeightSection } from '@/features/profile/BodyWeightSection'
import { ProfileDataState } from '@/features/profile/ProfileDataState'
import { profileDataUnavailable } from '@/features/profile/profileDataUnavailable'
import { ProfileStatistics } from '@/features/profile/ProfileStatistics'
import { profileLabels as labels } from '@/features/profile/profileLabels'
import { useProfileToday } from '@/features/profile/useProfileToday'
import { WellbeingSettings } from '@/features/wellbeing/WellbeingSettings'
import { hasWellbeingConsent } from '@/domain/wellbeing/wellbeingConsent'
import { useState } from 'react'
import { useAuth } from '@/features/auth/authContext'
import { useAccountService } from '@/features/account/useAccountService'
import { accountLabels } from '@/features/account/accountLabels'
import { calculateSevenDayWeight } from '@/domain/profile/bodyWeight'
import { weightKgLabel } from '@/features/profile/profileLabels'
import { useAccountSettings } from '@/application/settings/useAccountSettings'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { ProfileDisclosure } from '@/features/profile/ProfileDisclosure'
import { ProfileSettingsSection } from '@/features/profile/ProfileSettingsSection'
import { ProfileAccountSection } from '@/features/profile/ProfileAccountSection'
import { TrainingSettings } from '@/features/profile/TrainingSettings'
import { profileSettingsLabels as settings } from '@/features/profile/profileSettingsLabels'
import { signInMethodsLabel } from '@/features/profile/signInMethodsLabel'

export function Component() {
  const { profile, bodyWeights, retryProfile } = useWorkoutData()
  const { state } = useAuth(), account = useAccountService()
  const { settings: accountSettings, hasPendingWrites, updateSettings } = useAccountSettings()
  const [weightOpen, setWeightOpen] = useState(false), [wellbeingOpen, setWellbeingOpen] = useState(false)
  const today = useProfileToday(), unavailable = profileDataUnavailable(profile)
  const current = profile.items[0]
  const weightEnabled = hasValidHealthConsent(current), wellbeingEnabled = hasWellbeingConsent(current)
  const weight = calculateSevenDayWeight(bodyWeights.items, today)
  const weightsUnavailable = profileDataUnavailable(bodyWeights)
  const weightSummary = !weightEnabled ? settings.noWeightConsent : weightsUnavailable ? labels[weightsUnavailable]
    : weight.averageKg !== null ? labels.sevenDayAverageSummary(weightKgLabel(weight.averageKg))
    : weight.latest ? labels.latestWeight(weightKgLabel(weight.latest.weightKg)) : labels.noWeights
  const signInMethods = account.service ? signInMethodsLabel(account.service.providers) : null
  return <div className="space-y-6 px-4 py-6 md:px-0">
    <ScreenHeader layout="expanded" titleSize="large" title={labels.title} subtitle={<>
      <p className="break-all text-sm text-muted">{state.status === 'ready' ? state.session?.email : ''}</p>
      {signInMethods && <p className="text-sm text-muted">{signInMethods}</p>}
    </>} />
    <ProfileDisclosure id="profile-weight" title={labels.weight} summary={unavailable ? labels[unavailable] : weightSummary} open={weightOpen} onToggle={() => setWeightOpen(!weightOpen)}>
      {unavailable ? <ProfileDataState state={unavailable} retry={retryProfile} /> : hasValidHealthConsent(current) ? <BodyWeightSection today={today} profile={current} /> : <>
        <p className="text-sm leading-relaxed text-muted">{labels.intro}</p>
        <Link to={routes.profileConsent} className={getButtonClassName()}>{labels.enable}</Link>
        {/* A withdrawal sent with a weak signal is local until the server confirms it. */}
        {profile.hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
      </>}
    </ProfileDisclosure>
    <WellbeingSettings today={today} open={wellbeingOpen} onToggle={() => setWellbeingOpen(!wellbeingOpen)} />
    <ProfileStatistics today={today} />
    <h2 className="font-display text-xl font-semibold">{settings.settings}</h2>
    <TrainingSettings />
    <ProfileSettingsSection title={settings.health}>
      <div className="space-y-2">
        <a href="#profile-weight" onClick={() => setWeightOpen(true)} className="inline-flex min-h-touch items-center gap-2 text-sm font-semibold">{settings.manageWeight}</a>
        <p className="text-sm">{weightEnabled ? settings.enabled : settings.disabled}</p>
        <p className="text-sm leading-relaxed text-muted">{settings.weightPurpose}</p>
      </div>
      <div className="space-y-2">
        <a href="#profile-wellbeing" onClick={() => setWellbeingOpen(true)} className="inline-flex min-h-touch items-center gap-2 text-sm font-semibold">{settings.manageWellbeing}</a>
        <p className="text-sm">{wellbeingEnabled ? settings.enabled : settings.disabled}</p>
        <p className="text-sm leading-relaxed text-muted">{settings.wellbeingPurpose}</p>
      </div>
    </ProfileSettingsSection>
    <ProfileSettingsSection title={settings.appearance}>
      <SegmentedControl textCase="normal" label={settings.theme} value={accountSettings.themeMode} onChange={(themeMode) => updateSettings({ themeMode })} options={[
        { value: 'system', label: settings.system }, { value: 'light', label: settings.light }, { value: 'dark', label: settings.dark },
      ]} />
    </ProfileSettingsSection>
    {hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
    <AccountDataSection health={weightEnabled || wellbeingEnabled} />
    <ProfileAccountSection service={account.service} error={account.error} />
    <section aria-label={accountLabels.delete} className="space-y-4 border-t border-bd pt-6">
      <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{accountLabels.delete}</h2>
      <p className="text-sm text-muted">{settings.deleteHint}</p>
      {/* Owner's decision (9.12.2026): a quiet text action at the very bottom, so it is not pressed by accident.
          The deletion itself still asks for a recent sign-in and a confirmation. */}
      <Link to={routes.deleteAccount} className="inline-flex min-h-11 items-center font-display text-[12px] font-semibold uppercase tracking-[0.06em] text-crimson-ink hover:underline">{accountLabels.delete}</Link>
    </section>
  </div>
}
