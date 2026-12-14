import { routes } from '@/app/routes'

export const profileSettingsTab = 'ustawienia'
export const profileSettingsRoute = `${routes.profile}?tab=${profileSettingsTab}`
export const profileTrainingSettingsRoute = `${profileSettingsRoute}#profile-training`
export const profileWeightConsentSettingsRoute = `${profileSettingsRoute}#profile-weight-consent`
export const profileWellbeingConsentSettingsRoute = `${profileSettingsRoute}#profile-wellbeing-consent`
