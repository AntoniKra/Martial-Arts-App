import { useEffect } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { routes } from '@/app/routes'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { useAccountSettings } from '@/application/settings/useAccountSettings'
import { ScreenHeader } from '@/components/ScreenHeader'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { hasValidHealthConsent } from '@/domain/profile/bodyWeight'
import { hasWellbeingConsent } from '@/domain/wellbeing/wellbeingConsent'
import { accountLabels } from '@/features/account/accountLabels'
import { AccountDataSection } from '@/features/account/AccountDataSection'
import { useAccountService } from '@/features/account/useAccountService'
import { useAuth } from '@/features/auth/authContext'
import { AthleteCard } from '@/features/profile/AthleteCard'
import { BodyWeightSection } from '@/features/profile/BodyWeightSection'
import { ProfileAccountSection } from '@/features/profile/ProfileAccountSection'
import { ProfileHealthSettings } from '@/features/profile/ProfileHealthSettings'
import { ProfileSettingsSection } from '@/features/profile/ProfileSettingsSection'
import { ProfileStatistics } from '@/features/profile/ProfileStatistics'
import { ProfileWellbeingCard } from '@/features/profile/ProfileWellbeingCard'
import { TrainingSettings } from '@/features/profile/TrainingSettings'
import { profileLabels as labels } from '@/features/profile/profileLabels'
import { profileSettingsRoute, profileSettingsTab } from '@/features/profile/profileRoutes'
import { profileSettingsLabels as settings } from '@/features/profile/profileSettingsLabels'
import { useProfileToday } from '@/features/profile/useProfileToday'
import '@/features/profile/profile.css'

const segments = [
  { value: 'overview', label: labels.overview },
  { value: profileSettingsTab, label: settings.settings },
] as const

const settingsSections = ['#profile-training', '#profile-weight-consent', '#profile-wellbeing-consent']

export function Component() {
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const settingsSection = settingsSections.includes(hash)
  const tab = params.get('tab') === profileSettingsTab || settingsSection ? profileSettingsTab : 'overview'
  const { profile } = useWorkoutData()
  const { state } = useAuth()
  const account = useAccountService()
  const { settings: accountSettings, hasPendingWrites, updateSettings } = useAccountSettings()
  const today = useProfileToday()
  const athlete = profile.items[0]
  const weightEnabled = hasValidHealthConsent(athlete)
  const wellbeingEnabled = hasWellbeingConsent(athlete)

  useEffect(() => {
    if (settingsSection) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'nearest' })
  }, [hash, settingsSection, profile.status, profile.complete, profile.invalidDocumentIds.length])

  return <div className="profile-screen">
    <ScreenHeader layout="expanded" titleSize="large" title={labels.title} />
    <AthleteCard email={state.status === 'ready' ? state.session?.email ?? '' : ''} service={account.service}
      category={weightEnabled ? athlete?.weightClassLabel : null} />
    <SegmentedControl ariaLabel={labels.title} options={segments} value={tab} className="plan-segments profile-tabs"
      onChange={(next) => {
        if (next !== tab) void navigate(next === profileSettingsTab ? profileSettingsRoute : routes.profile, { flushSync: true })
      }} />
    {tab === 'overview' ? <>
      <BodyWeightSection today={today} />
      <ProfileWellbeingCard today={today} />
      <ProfileStatistics today={today} />
    </> : <>
      <TrainingSettings />
      <ProfileSettingsSection title={settings.appearance} icon="appearance">
        <SegmentedControl textCase="normal" label={settings.theme} value={accountSettings.themeMode}
          onChange={(themeMode) => updateSettings({ themeMode })} options={[
            { value: 'system', label: settings.system }, { value: 'light', label: settings.light }, { value: 'dark', label: settings.dark },
          ]} />
      </ProfileSettingsSection>
      {hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
      <ProfileHealthSettings />
      <AccountDataSection health={weightEnabled || wellbeingEnabled} />
      <ProfileAccountSection service={account.service} error={account.error} />
      <section aria-label={accountLabels.delete} className="profile-delete-zone">
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{accountLabels.delete}</h2>
        <p className="text-sm text-muted">{settings.deleteHint}</p>
        <Link to={routes.deleteAccount} className="inline-flex min-h-11 items-center font-display text-[12px] font-semibold uppercase tracking-[0.06em] text-crimson-ink hover:underline">{accountLabels.delete}</Link>
      </section>
    </>}
  </div>
}
