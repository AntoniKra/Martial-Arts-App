import { AuthFrame } from './AuthFrame'
import { authLabels } from './authLabels'

export function AuthLoadingScreen() {
  return <AuthFrame title={authLabels.brand} decoration="none">
    <p role="status" className="auth-notice flex items-center gap-3">
      <span aria-hidden="true" className="size-4 shrink-0 rounded-[1px] border-2 border-current border-r-transparent motion-safe:animate-spin" />
      {authLabels.loading}
    </p>
  </AuthFrame>
}
