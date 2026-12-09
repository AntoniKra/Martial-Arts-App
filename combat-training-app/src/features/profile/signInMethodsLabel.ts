import { profileSettingsLabels as labels } from './profileSettingsLabels'

/** Header line under the e-mail address; null when the account has no method the app offers. */
export function signInMethodsLabel(providers: readonly string[]): string | null {
  const methods = [
    providers.includes('password') ? labels.passwordProvider : null,
    providers.includes('google.com') ? labels.googleProvider : null,
  ].filter((method) => method !== null)
  return methods.length ? labels.signInMethods(methods.join(labels.signInMethodsSeparator)) : null
}
