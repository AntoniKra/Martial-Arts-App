import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { AuthFrame } from './AuthFrame'
import { useAuth } from './authContext'
import { authLabels as labels } from './authLabels'
import { SignOutButton } from './SignOutButton'
import { subscribeToVerificationOnReturn } from './subscribeToVerificationOnReturn'
import { verificationRetrySeconds } from './verificationCooldown'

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

  return (
    <AuthFrame title={labels.verifyTitle} panel={{ entry: 'verify', initiallyOpen: true }}>
      <p className="text-sm text-muted">{labels.verifyInfo}</p>
      {session && <p className="break-all text-sm font-semibold">{session.email}</p>}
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
