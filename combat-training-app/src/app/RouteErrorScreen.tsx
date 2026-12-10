import { useEffect } from 'react'
import { useRouteError } from 'react-router-dom'
import { routes } from '@/app/routes'
import { Button } from '@/components/ui/Button'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { AuthFrame } from '@/features/auth/AuthFrame'
import { routeErrorKind } from './routeErrorKind'
import { routeErrorLabels as labels } from './routeErrorLabels'

export function RouteErrorScreen() {
  const error = useRouteError()
  const kind = routeErrorKind(error)
  // An unknown address is expected input, not a fault worth a console error.
  useEffect(() => { if (kind !== 'notFound') console.error(error) }, [error, kind])

  if (kind === 'notFound') return <AuthFrame title={labels.notFoundTitle}>
    <p className="text-sm leading-relaxed text-muted">{labels.notFound}</p>
    <div className="mt-6 flex flex-col gap-3">
      <a href={routes.home} className={getButtonClassName()}>{labels.home}</a>
    </div>
  </AuthFrame>

  return <AuthFrame title={labels.title}>
    <p role="alert" className="text-sm leading-relaxed text-muted">
      {kind === 'chunkLoad' ? labels.chunkLoadError : labels.unexpectedError}
    </p>
    <div className="mt-6 flex flex-col gap-3">
      <Button onClick={() => window.location.reload()}>{labels.reload}</Button>
      <a href={routes.home} className={getButtonClassName({ variant: 'secondary' })}>{labels.home}</a>
    </div>
  </AuthFrame>
}
