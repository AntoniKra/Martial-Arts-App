import { describe, expect, it } from 'vitest'
import { routeErrorKind } from './routeErrorKind'

// Same shape as the router's own error response for an unmatched address.
const routerResponse = (status: number, statusText: string) => ({ status, statusText, internal: true, data: `Error: No route matches URL "/welcome"` })

describe('routeErrorKind', () => {
  it('treats the router 404 for an unknown address as a missing page', () => {
    expect(routeErrorKind(routerResponse(404, 'Not Found'))).toBe('notFound')
  })

  it('keeps other router responses and thrown errors unexpected', () => {
    expect(routeErrorKind(routerResponse(500, 'Server Error'))).toBe('unexpected')
    expect(routeErrorKind(new Error('Unexpected failure'))).toBe('unexpected')
    expect(routeErrorKind({ status: 404 })).toBe('unexpected')
  })

  it('recognizes a failed lazy import', () => {
    expect(routeErrorKind(new TypeError('Failed to fetch dynamically imported module: https://example.test/assets/page.js'))).toBe('chunkLoad')
  })
})
