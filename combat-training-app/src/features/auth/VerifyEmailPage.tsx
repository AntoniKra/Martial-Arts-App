import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { AuthFrame } from './AuthFrame'
import { useAuth } from './authContext'
import { authLabels as labels } from './authLabels'
import { SignOutButton } from './SignOutButton'
import { subscribeToVerificationOnReturn } from './subscribeToVerificationOnReturn'
import { verificationRetrySeconds } from './verificationCooldown'
import { webmailLinkFor } from './webmailLink'

function ExternalIcon() {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2}>
    <path d="M6 3H3v10h10v-3M9 2h5v5M14 2 7 9" />
  </svg>
}

export function VerifyEmailPage() {
  const auth = useAuth()
  const [now, setNow] = useState(Date.now)
  const [unverified, setUnverified] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const { refreshVerification } = auth
  const session = auth.state.status === 'ready' ? auth.state.session : null
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => subscribeToVerificationOnReturn(session, refreshVerification), [session, refreshVerification])
  const seconds = verificationRetrySeconds(auth.verificationSentAt, now)
  const webmail = session ? webmailLinkFor(session.email) : null
  const hint = labels.verifyHint

  return (
    <AuthFrame title={labels.verifyTitle} panel={{ entry: 'verify', initiallyOpen: true }}>
      <p className="auth-verify-wait"><span aria-hidden="true" />{labels.verifyWaiting}</p>
      {session && <div className="auth-verify-address">
        <span>{labels.verifySentTo}</span>
        <strong>{session.email}</strong>
        {webmail && <a href={webmail.url} target="_blank" rel="noopener noreferrer">
          {labels.verifyOpenWebmail(webmail.name)}<ExternalIcon /><span className="sr-only"> {labels.opensInNewTab}</span>
        </a>}
      </div>}
      <p className="auth-verify-hint">{hint.before}<b>{hint.spam}</b>{hint.or}<b>{hint.offers}</b>{hint.after}</p>
      {auth.verificationError && <p role="alert" className="auth-notice">{auth.verificationError}</p>}
      {actionError && <p role="alert" className="auth-notice">{actionError}</p>}
      {auth.verificationSentAt !== null && <p role="status" className="auth-notice">{labels.verificationSent}</p>}
      {unverified && <p role="status" className="auth-notice">{labels.stillUnverified}</p>}
      <div className="flex flex-col gap-3">
        <Button className="auth-primary" loading={auth.busy} onClick={async () => {
          setActionError(await auth.execute(async () => {
            setUnverified(!(await refreshVerification()))
          }))
        }}>{labels.checkVerification}</Button>
        <Button variant="secondary" className="tabular-nums" disabled={seconds > 0 || auth.busy}
          onClick={() => void auth.sendVerification()}>{seconds > 0 ? labels.resendWait(seconds) : labels.resend}</Button>
        <SignOutButton onError={setActionError} />
      </div>
    </AuthFrame>
  )
}
