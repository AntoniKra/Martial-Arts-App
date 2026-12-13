import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { isActiveWorkoutPath, resolveAuthRoute } from '@/application/auth/resolveAuthRoute'
import { Button } from '@/components/ui/Button'
import { AuthFrame } from './AuthFrame'
import { useAuth } from './authContext'
import { authLabels } from './authLabels'
import { AuthLoadingScreen } from './AuthLoadingScreen'

export function AuthGate() {
  const { state } = useAuth()
  const location = useLocation()
  // A route already visited with a session is not an incoming deep link when that session ends.
  const [authenticatedLocationKey, setAuthenticatedLocationKey] = useState<string | null>(null)
  if (state.status === 'ready' && state.session && authenticatedLocationKey !== location.key) {
    setAuthenticatedLocationKey(location.key)
  }
  const [admission, setAdmission] = useState({ pathname: location.pathname, admitted: false })
  const canAdmit = isActiveWorkoutPath(location.pathname) && state.status === 'ready' && state.session?.emailVerified === true
  if (admission.pathname !== location.pathname || (canAdmit && !admission.admitted)) {
    setAdmission({ pathname: location.pathname, admitted: canAdmit })
  }
  const decision = resolveAuthRoute(state, location.pathname,
    location.pathname + location.search + location.hash, admission.pathname === location.pathname && admission.admitted,
    location.state?.returnTo ?? new URLSearchParams(location.search).get('returnTo'), authenticatedLocationKey === location.key)

  if (decision.type === 'allow') return <Outlet />
  if (decision.type === 'redirect') {
    return <>
      <Navigate to={decision.to} state={{ returnTo: decision.returnTo }} replace />
      <AuthLoadingScreen />
    </>
  }
  if (decision.type === 'loading') return <AuthLoadingScreen />
  return (
    <AuthFrame title={authLabels.brand}>
      <p role="alert">{authLabels.sessionError}</p>
      <Button variant="secondary" size="sm" className="mt-4 w-full" onClick={() => window.location.reload()}>
        {authLabels.retrySession}
      </Button>
    </AuthFrame>
  )
}
