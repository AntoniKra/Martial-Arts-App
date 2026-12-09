import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { AuthService } from '@/application/auth/authService'
import {
  classifyEmailLinkError, parseEmailActionLink, resolveEmailActionScreen,
  type EmailActionLink, type EmailActionProgress, type EmailActionScreen,
} from '@/application/auth/emailAction'
import { BrandMark } from '@/components/brand/BrandMark'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { useAuth } from '../authContext'
import { authLabels } from '../authLabels'
import { mapAuthError } from '../mapAuthError'
import { minPasswordLength, validateAuthForm } from '../validateAuthForm'
import { ActionEmblem, type EmblemIcon, type EmblemTone } from './ActionEmblem'
import { emailActionLabels as labels } from './emailActionLabels'
import '../auth.css'
import './emailAction.css'

type LinkWithCode = Exclude<EmailActionLink, { mode: 'unsupported' }>

// One request per code: StrictMode and remounts must not apply a one-time code twice, because the
// second attempt would report it as used. Failures that never reached the server can be retried.
const runs = new Map<string, Promise<EmailActionProgress>>()

function runEmailLink(service: AuthService, link: LinkWithCode): Promise<EmailActionProgress> {
  const failed = (error: unknown): EmailActionProgress => ({
    step: link.mode === 'verifyEmail' ? 'verify-failed' : 'reset-failed', failure: classifyEmailLinkError(error),
  })
  if (navigator.onLine === false) return Promise.resolve(failed({ code: 'auth/network-request-failed' }))
  const key = `${link.mode}:${link.code}`
  let run = runs.get(key)
  if (!run) {
    const request: Promise<EmailActionProgress> = link.mode === 'verifyEmail'
      ? service.applyEmailVerification(link.code).then(() => ({ step: 'verified' }))
      : service.checkPasswordResetCode(link.code).then((email) => ({ step: 'reset-form', email }))
    run = request.catch(failed)
    runs.set(key, run)
    void run.then((progress) => {
      if ('failure' in progress && progress.failure !== 'used') runs.delete(key)
    })
  }
  return run
}

const screenLook: Record<EmailActionScreen, { icon: EmblemIcon; tone: EmblemTone; arc: number; spinning?: boolean }> = {
  checking: { icon: 'loading', tone: 'neutral', arc: 22, spinning: true },
  verified: { icon: 'check', tone: 'success', arc: 100 },
  expired: { icon: 'alert', tone: 'danger', arc: 64 },
  reset: { icon: 'lock', tone: 'neutral', arc: 0 },
  'reset-done': { icon: 'check', tone: 'success', arc: 100 },
  'reset-expired': { icon: 'alert', tone: 'danger', arc: 64 },
  offline: { icon: 'offline', tone: 'neutral', arc: 0 },
  failed: { icon: 'alert', tone: 'danger', arc: 64 },
  unsupported: { icon: 'alert', tone: 'neutral', arc: 0 },
}

function BadgeIcon({ icon }: { icon: EmblemIcon }) {
  const common = { viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false } as const
  switch (icon) {
    case 'check': return <svg {...common} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="square"><path d="M2.5 8.5 6.2 12 13.5 4.5" /></svg>
    case 'alert': return <svg {...common} fill="currentColor"><path d="M6.8 1.5h2.4v8.2H6.8zM6.8 11.6h2.4V14H6.8z" /></svg>
    case 'lock': return <svg {...common} fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 7h10v7H3zM5 7V5a3 3 0 0 1 6 0v2" /></svg>
    case 'offline': return <svg {...common} fill="none" stroke="currentColor" strokeWidth={2}><path d="M1.5 5.5a9.5 9.5 0 0 1 13 0M4 8.5a6 6 0 0 1 8 0M2 1.5l12 13" /></svg>
    case 'loading': return <svg {...common} fill="currentColor"><path d="M1.5 7h3v3h-3zM6.5 7h3v3h-3zM11.5 7h3v3h-3z" /></svg>
  }
}

function WithEmail({ parts }: { parts: { before: string; email: string; after: string } }) {
  return <>{parts.before}<strong>{parts.email}</strong>{parts.after}</>
}

// Busy buttons stay enabled (the cut-corner gradient disappears on :disabled) and ignore repeated presses.
function ActionButton({ children, onClick, secondary = false, busy = false }: {
  children: ReactNode; onClick: () => void; secondary?: boolean; busy?: boolean
}) {
  return <button type="button" aria-busy={busy || undefined} onClick={() => { if (!busy) onClick() }}
    className={secondary ? 'auth-entry auth-entry-secondary' : 'auth-entry auth-primary'}>{children}</button>
}

export function EmailActionPage() {
  const auth = useAuth()
  const { service, refreshVerification, sendVerification } = auth
  const location = useLocation()
  const navigate = useNavigate()
  const link = useMemo(() => parseEmailActionLink(location.search), [location.search])
  const [attempt, setAttempt] = useState(0)
  const [progress, setProgress] = useState<EmailActionProgress>(link.mode === 'unsupported' ? { step: 'unsupported' } : { step: 'checking' })
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const refreshed = useRef(false)
  const authReady = auth.state.status === 'ready'
  const session = auth.state.status === 'ready' ? auth.state.session : null
  const screen = resolveEmailActionScreen(progress, session)
  const look = screenLook[screen]

  useEffect(() => {
    if (link.mode === 'unsupported') return
    let current = true
    void runEmailLink(service, link).then((next) => { if (current) setProgress(next) })
    return () => { current = false }
  }, [service, link, attempt])

  // The signed-in account in this browser learns about the verification at once, so the app opens.
  useEffect(() => {
    if (progress.step !== 'verified' || !session || session.emailVerified || refreshed.current) return
    refreshed.current = true
    void refreshVerification()
  }, [progress.step, session, refreshVerification])

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [screen])

  function go(to: string, state?: object) { void navigate(to, { replace: true, state }) }

  function retry() {
    setProgress({ step: 'checking' })
    setAttempt((value) => value + 1)
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (progress.step !== 'reset-form' || link.mode !== 'resetPassword' || busy) return
    const result = validateAuthForm('register', { email: progress.email, password })
    if (!result.ok && result.errors.password) {
      setPasswordError(result.errors.password)
      return
    }
    setBusy(true)
    setPasswordError(null)
    try {
      await service.confirmPasswordReset(link.code, password)
      setProgress({ step: 'reset-done', email: progress.email })
    } catch (error) {
      if (classifyEmailLinkError(error) === 'used') setProgress({ step: 'reset-failed', failure: 'used' })
      else setPasswordError(mapAuthError(error) ?? authLabels.errors.unknown)
    } finally {
      setBusy(false)
    }
  }

  const copy = (() => {
    const screens = labels.screens
    switch (screen) {
      case 'verified': return { ...screens.verified, description: session?.email
        ? <WithEmail parts={screens.verified.description(session.email)} /> : screens.verified.descriptionWithoutEmail }
      case 'expired': return { ...screens.expired, description: session ? screens.expired.description : screens.expired.descriptionSignedOut }
      case 'reset': return { ...screens.reset, description: progress.step === 'reset-form' ? <WithEmail parts={screens.reset.description(progress.email)} /> : null }
      case 'reset-done': return screens.resetDone
      case 'reset-expired': return screens.resetExpired
      default: return screens[screen]
    }
  })()

  const actions = (() => {
    if (!authReady) return null
    switch (screen) {
      case 'verified': return session
        ? <ActionButton onClick={() => go('/')}>{labels.goToApp}</ActionButton>
        : <ActionButton onClick={() => go('/login', { authPanelOpener: 'login' })}>{labels.signIn}</ActionButton>
      case 'expired': return session
        ? <ActionButton busy={auth.busy} onClick={() => void sendVerification().then(() => go('/verify-email'))}>{labels.sendNewLink}</ActionButton>
        : <ActionButton onClick={() => go('/login', { authPanelOpener: 'login' })}>{labels.signIn}</ActionButton>
      case 'reset-done': return <ActionButton onClick={() => go('/login', { authPanelOpener: 'login', prefillEmail: progress.step === 'reset-done' ? progress.email : undefined })}>
        {labels.signIn}</ActionButton>
      case 'reset-expired': return <>
        <ActionButton onClick={() => go('/forgot-password')}>{labels.sendNewLink}</ActionButton>
        <ActionButton secondary onClick={() => go('/login')}>{labels.goToLogin}</ActionButton>
      </>
      case 'offline':
      case 'failed': return <ActionButton onClick={retry}>{labels.retry}</ActionButton>
      case 'unsupported': return session?.emailVerified
        ? <ActionButton onClick={() => go('/')}>{labels.goToApp}</ActionButton>
        : <ActionButton onClick={() => go('/login')}>{labels.goToLogin}</ActionButton>
      default: return null
    }
  })()

  const ruleMet = password.length >= minPasswordLength

  return (
    <main className="auth-frame auth-action motion-controls" data-screen={screen}>
      <section className="auth-stage" aria-labelledby="email-action-title" aria-busy={screen === 'checking' || undefined}>
        <header className="auth-stage-header">
          <span className="auth-brand has-mark"><span className="auth-brand-mark"><BrandMark /></span>{authLabels.brand}</span>
          <ThemeToggle />
        </header>
        <div className="auth-action-visual" key={screen}>
          <ActionEmblem {...look} />
          <p className="auth-status-badge" data-tone={look.tone}><BadgeIcon icon={look.icon} />{copy.badge}</p>
        </div>
        <div className="auth-stage-bottom">
          <div className="auth-welcome-copy auth-action-copy">
            <p className="auth-eyebrow">{copy.eyebrow}</p>
            <h1 id="email-action-title" ref={heading} tabIndex={-1}>{copy.title}</h1>
            {copy.description && <p className="auth-welcome-description">{copy.description}</p>}
          </div>
          {screen === 'verified' && authReady && !session && <p className="auth-action-note">{labels.screens.verified.elsewhere}</p>}
          {screen === 'reset' && <form className="auth-action-form" noValidate onSubmit={(event) => void savePassword(event)}>
            <label htmlFor="email-action-password">{labels.newPassword}</label>
            <div className="auth-action-field">
              <input id="email-action-password" className="auth-field" type={passwordVisible ? 'text' : 'password'}
                autoComplete="new-password" value={password} aria-invalid={passwordError ? true : undefined}
                aria-describedby={passwordError ? 'email-action-password-error email-action-password-rule' : 'email-action-password-rule'}
                onChange={(event) => { setPassword(event.target.value); setPasswordError(null) }} />
              <button type="button" aria-label={passwordVisible ? labels.hidePasswordLabel : labels.showPasswordLabel}
                aria-pressed={passwordVisible} onClick={() => setPasswordVisible((value) => !value)}>
                {passwordVisible ? labels.hidePassword : labels.showPassword}
              </button>
            </div>
            <p id="email-action-password-rule" className="auth-action-hint" data-met={ruleMet || undefined}>
              {ruleMet && <BadgeIcon icon="check" />}
              <span><b>{labels.passwordRule}</b>{ruleMet && <> — {labels.passwordRuleMet}</>}</span>
            </p>
            {passwordError && <p id="email-action-password-error" role="alert" className="auth-notice">{passwordError}</p>}
            <div className="auth-entry-actions">
              <button type="submit" className="auth-entry auth-primary" aria-busy={busy || undefined}>{labels.savePassword}</button>
            </div>
          </form>}
          {actions && <div className="auth-entry-actions">{actions}</div>}
        </div>
      </section>
    </main>
  )
}
