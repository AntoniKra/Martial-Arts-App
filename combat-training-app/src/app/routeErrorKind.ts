import { isRouteErrorResponse } from 'react-router-dom'
import { isChunkLoadError } from './isChunkLoadError'

export type RouteErrorKind = 'notFound' | 'chunkLoad' | 'unexpected'

/** An unknown address is not a failure of the app, so it gets its own screen. */
export function routeErrorKind(error: unknown): RouteErrorKind {
  if (isRouteErrorResponse(error) && error.status === 404) return 'notFound'
  return isChunkLoadError(error) ? 'chunkLoad' : 'unexpected'
}
