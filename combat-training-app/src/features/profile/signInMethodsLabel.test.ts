import { describe, expect, it } from 'vitest'
import { signInMethodsLabel } from './signInMethodsLabel'

describe('signInMethodsLabel', () => {
  it('names the email and password method instead of a bare provider word', () => {
    expect(signInMethodsLabel(['password'])).toBe('Logowanie: e-mail i hasło')
  })

  it('names Google sign-in', () => {
    expect(signInMethodsLabel(['google.com'])).toBe('Logowanie: Google')
  })

  it('lists both methods when the account has both, password first', () => {
    expect(signInMethodsLabel(['google.com', 'password'])).toBe('Logowanie: e-mail i hasło lub Google')
  })

  it('returns null when no known method is linked', () => {
    expect(signInMethodsLabel([])).toBeNull()
    expect(signInMethodsLabel(['phone'])).toBeNull()
  })
})
