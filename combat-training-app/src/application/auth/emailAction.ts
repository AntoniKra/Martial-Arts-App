import type { AuthSession } from './authService'

/** A link from an account email: Firebase puts the action in `mode` and the one-time code in `oobCode`. */
export type EmailActionLink =
  | { mode: 'verifyEmail' | 'resetPassword'; code: string }
  | { mode: 'unsupported' }

export function parseEmailActionLink(search: string): EmailActionLink {
  const params = new URLSearchParams(search)
  const mode = params.get('mode')
  const code = params.get('oobCode')?.trim()
  if (!code || (mode !== 'verifyEmail' && mode !== 'resetPassword')) return { mode: 'unsupported' }
  return { mode, code }
}

/** `used`: the code expired or was already applied; `offline`: nothing reached the server, so the code is still valid. */
export type EmailLinkFailure = 'used' | 'offline' | 'failed'

export function classifyEmailLinkError(error: unknown): EmailLinkFailure {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined
  switch (code) {
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code': return 'used'
    case 'auth/network-request-failed': return 'offline'
    default: return 'failed'
  }
}

export type EmailActionProgress =
  | { step: 'checking' }
  | { step: 'verified' }
  | { step: 'verify-failed'; failure: EmailLinkFailure }
  | { step: 'reset-form'; email: string }
  | { step: 'reset-done'; email: string }
  | { step: 'reset-failed'; failure: EmailLinkFailure }
  | { step: 'unsupported' }

export type EmailActionScreen =
  | 'checking' | 'verified' | 'expired' | 'reset' | 'reset-done' | 'reset-expired' | 'offline' | 'failed' | 'unsupported'

/**
 * A used verification link is not an error for an account that is already verified: opening the same
 * link twice, or after the app already noticed the verification, ends on the confirmation screen.
 */
export function resolveEmailActionScreen(progress: EmailActionProgress, session: AuthSession | null): EmailActionScreen {
  switch (progress.step) {
    case 'checking': return 'checking'
    case 'verified': return 'verified'
    case 'reset-form': return 'reset'
    case 'reset-done': return 'reset-done'
    case 'unsupported': return 'unsupported'
    case 'verify-failed':
      if (progress.failure === 'used') return session?.emailVerified ? 'verified' : 'expired'
      return progress.failure
    case 'reset-failed':
      return progress.failure === 'used' ? 'reset-expired' : progress.failure
  }
}
