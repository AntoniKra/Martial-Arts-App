import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { safeReturnTo } from '@/application/auth/resolveAuthRoute'
import { Button } from '@/components/ui/Button'
import { clearCleanupError, deletionNotice, readDeletionNotice, readCleanupError, subscribeCleanup } from '@/infrastructure/storage/accountDeletionNotice'
import { AuthFrame, type AuthEntry } from './AuthFrame'
import { useAuth } from './authContext'
import { GoogleMark } from './GoogleMark'
import { authLabels as labels } from './authLabels'
import { minPasswordLength, validateAuthForm, type AuthFormErrors, type AuthFormMode, type AuthFormValues } from './validateAuthForm'

export function AuthFormPage({ mode }: { mode: AuthFormMode }) {
  const [accountDeleted] = useState(() => mode === 'login' && readDeletionNotice())
  useEffect(() => { if (accountDeleted) deletionNotice.clear() }, [accountDeleted])
  // Shown once: read at mount or when the failure is reported while this screen is open, then cleared.
  const [cleanupError, setCleanupError] = useState(readCleanupError)
  useEffect(() => subscribeCleanup(() => setCleanupError(readCleanupError())), [])
  useEffect(() => { if (cleanupError) clearCleanupError() }, [cleanupError])
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const inFlight = useRef(false)
  // After a password reset the login form starts with the account's address.
  const [values, setValues] = useState<AuthFormValues>(() => ({
    email: mode === 'login' && typeof location.state?.prefillEmail === 'string' ? location.state.prefillEmail : '', password: '',
  }))
  const [errors, setErrors] = useState<AuthFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [resetSent, setResetSent] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const title = mode === 'login' ? labels.login : mode === 'register' ? labels.register : labels.resetTitle
  const incomingOpener = location.state?.authPanelOpener
  const opener = incomingOpener === 'login' || incomingOpener === 'register' ? incomingOpener : undefined
  const modeState = { ...location.state, authPanelOpener: opener ?? (mode === 'register' ? 'register' : 'login'), authPanelSlideIn: false }
  const destination = (screen: AuthFormMode) => ({ pathname: `/${screen}`, search: location.search })

  function change(field: keyof AuthFormValues) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target
      setValues((current) => ({ ...current, [field]: value }))
      setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current))
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    const result = validateAuthForm(mode, values)
    if (!result.ok) {
      setErrors(result.errors)
      ;(result.errors.email ? emailRef : passwordRef).current?.focus()
      return
    }
    setErrors({})
    const { email, password } = result.values
    inFlight.current = true
    try {
      const error = await auth.execute(async () => {
        if (mode === 'register') await auth.service.register(email, password)
        else if (mode === 'login') await auth.service.signIn(email, password)
        else await auth.service.requestPasswordReset(email)
      })
      setFormError(error)
      if (error !== null) return
      if (mode === 'forgot-password') setResetSent(true)
      // The new account is already signed in and redirected to /verify-email, which shows the sending result.
      if (mode === 'register') await auth.sendVerification()
    } finally {
      inFlight.current = false
    }
  }

  async function continueWithGoogle() {
    if (inFlight.current) return
    inFlight.current = true
    setGooglePending(true)
    try {
      // A full Google redirect replaces history state. Keep only the validated destination in its return URL.
      const returnTo = safeReturnTo(location.state?.returnTo ?? new URLSearchParams(location.search).get('returnTo'))
      if (returnTo !== '/') {
        await navigate({ search: new URLSearchParams({ returnTo }).toString() }, { replace: true, state: location.state })
      }
      setFormError(await auth.execute(() => auth.service.signInWithGoogle()))
    } finally {
      inFlight.current = false
      setGooglePending(false)
    }
  }

  const shownError = formError ?? (mode === 'forgot-password' ? null : auth.redirectError)
  const cleanupPending = auth.state.status === 'ready' && auth.state.cacheCleanupPending

  function openEntry(entry: AuthEntry) {
    if (entry !== 'verify') void navigate(destination(entry), { state: { ...location.state, authPanelOpener: entry, authPanelSlideIn: true } })
  }

  return (
    <AuthFrame title={resetSent ? labels.resetSentTitle : title}
      panel={{ entry: mode === 'forgot-password' ? undefined : mode, opener, onEntry: openEntry,
        slideIn: location.state?.authPanelSlideIn === true,
        initiallyOpen: mode !== 'login' || Boolean(opener || cleanupError || cleanupPending || accountDeleted || shownError) }}>
      {mode !== 'forgot-password' && <nav aria-label={labels.accessMode} className="auth-modes">
        {mode === 'login' ? <span aria-current="page">{labels.login}</span>
          : <Link to={destination('login')} state={modeState}>{labels.login}</Link>}
        {mode === 'register' ? <span aria-current="page">{labels.register}</span>
          : <Link to={destination('register')} state={modeState}>{labels.register}</Link>}
      </nav>}
      {cleanupError && <p role="alert" className="auth-notice">{labels.cleanupError}</p>}
      {cleanupPending && <p role="alert" className="auth-notice">{labels.logoutCleanupPending}</p>}
      {accountDeleted && <p role="status" className="auth-notice">{labels.accountDeleted}</p>}
      {shownError && <p role="alert" className="auth-notice">{shownError}</p>}
      {resetSent && <p role="status" className="auth-notice">{labels.resetSent}</p>}
      {mode === 'forgot-password' ? !resetSent && <p className="text-sm text-muted">{labels.resetInfo}</p> : <>
        <Button variant="secondary" className="auth-google w-full" loading={googlePending} disabled={auth.busy} onClick={continueWithGoogle}>
          <GoogleMark />
          <span>{labels.continueWithGoogle}</span>
        </Button>
        <div className="flex items-center gap-3 text-sm text-muted">
          <span aria-hidden="true" className="h-px flex-1 bg-bd" />
          {labels.alternativeSignIn}
          <span aria-hidden="true" className="h-px flex-1 bg-bd" />
        </div>
      </>}
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="auth-email" className="mb-2 block text-sm">{labels.email}</label>
          <input ref={emailRef} id="auth-email" name="email" type="email" autoComplete="email" required
            value={values.email} onChange={change('email')}
            aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? 'email-error' : undefined}
            className="auth-field" />
          {errors.email && <p id="email-error" className="mt-2 text-sm text-crimson-ink" role="alert">{errors.email}</p>}
        </div>
        {mode !== 'forgot-password' && <div>
          <label htmlFor="auth-password" className="mb-2 block text-sm">{labels.password}</label>
          <input ref={passwordRef} id="auth-password" name="password" type="password" required
            minLength={mode === 'register' ? minPasswordLength : undefined}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            value={values.password} onChange={change('password')}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? 'password-error' : mode === 'register' ? 'password-hint' : undefined}
            className="auth-field" />
          {mode === 'register' && <p id="password-hint" className="mt-2 text-sm text-muted">{labels.passwordHint}</p>}
          {errors.password && <p id="password-error" className="mt-2 text-sm text-crimson-ink" role="alert">{errors.password}</p>}
        </div>}
        {mode === 'login' && <Link className="flex min-h-touch w-fit items-center self-end text-sm text-crimson-ink"
          to={destination('forgot-password')} state={modeState}>{labels.forgotPassword}</Link>}
        <Button className="auth-primary" type="submit" loading={auth.busy && !googlePending} disabled={googlePending}>
          {mode === 'forgot-password' ? labels.reset : title}
        </Button>
      </form>
      {mode === 'forgot-password' && <Link className="flex min-h-touch w-fit items-center text-sm text-crimson-ink"
        to={destination('login')} state={modeState}>{labels.login}</Link>}
    </AuthFrame>
  )
}
