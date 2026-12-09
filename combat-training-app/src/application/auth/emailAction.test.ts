import { describe, expect, it } from 'vitest'
import { classifyEmailLinkError, parseEmailActionLink, resolveEmailActionScreen, type EmailActionProgress } from './emailAction'

const verified = { uid: 'athlete', email: 'athlete@example.test', emailVerified: true }
const unverified = { ...verified, emailVerified: false }

describe('parseEmailActionLink', () => {
  it('reads the action and the one-time code from a Firebase email link', () => {
    expect(parseEmailActionLink('?mode=verifyEmail&oobCode=abc&apiKey=key&lang=pl')).toEqual({ mode: 'verifyEmail', code: 'abc' })
    expect(parseEmailActionLink('?mode=resetPassword&oobCode=xyz&continueUrl=https%3A%2F%2Fapp.test%2F'))
      .toEqual({ mode: 'resetPassword', code: 'xyz' })
  })

  it.each([
    ['', 'no parameters'],
    ['?mode=verifyEmail', 'a missing code'],
    ['?mode=verifyEmail&oobCode=%20', 'a blank code'],
    ['?mode=recoverEmail&oobCode=abc', 'an email change, which the app does not offer'],
    ['?mode=signIn&oobCode=abc', 'an email sign-in link'],
  ])('treats %j as unsupported (%s)', (search) => {
    expect(parseEmailActionLink(search)).toEqual({ mode: 'unsupported' })
  })
})

describe('classifyEmailLinkError', () => {
  it.each([
    [{ code: 'auth/expired-action-code' }, 'used'],
    [{ code: 'auth/invalid-action-code' }, 'used'],
    [{ code: 'auth/network-request-failed' }, 'offline'],
    [{ code: 'auth/user-disabled' }, 'failed'],
    [new Error('boom'), 'failed'],
    [undefined, 'failed'],
  ])('maps %j to %s', (error, failure) => {
    expect(classifyEmailLinkError(error)).toBe(failure)
  })
})

describe('resolveEmailActionScreen', () => {
  it('shows a used verification link as confirmed when the signed-in account is already verified', () => {
    const progress: EmailActionProgress = { step: 'verify-failed', failure: 'used' }
    expect(resolveEmailActionScreen(progress, verified)).toBe('verified')
    expect(resolveEmailActionScreen(progress, unverified)).toBe('expired')
    expect(resolveEmailActionScreen(progress, null)).toBe('expired')
  })

  it('keeps the network and unknown failures apart from used links', () => {
    expect(resolveEmailActionScreen({ step: 'verify-failed', failure: 'offline' }, verified)).toBe('offline')
    expect(resolveEmailActionScreen({ step: 'reset-failed', failure: 'offline' }, null)).toBe('offline')
    expect(resolveEmailActionScreen({ step: 'reset-failed', failure: 'failed' }, null)).toBe('failed')
    expect(resolveEmailActionScreen({ step: 'reset-failed', failure: 'used' }, verified)).toBe('reset-expired')
  })

  it('maps the remaining steps one to one', () => {
    expect(resolveEmailActionScreen({ step: 'checking' }, null)).toBe('checking')
    expect(resolveEmailActionScreen({ step: 'verified' }, null)).toBe('verified')
    expect(resolveEmailActionScreen({ step: 'reset-form', email: 'a@b.test' }, null)).toBe('reset')
    expect(resolveEmailActionScreen({ step: 'reset-done', email: 'a@b.test' }, null)).toBe('reset-done')
    expect(resolveEmailActionScreen({ step: 'unsupported' }, null)).toBe('unsupported')
  })
})
