import { describe, expect, it } from 'vitest'
import { profileInitials } from './profileInitials'

describe('profileInitials', () => {
  it.each([
    ['  żaneta anna  łoś ', 'athlete@example.test', 'ŻŁ'],
    ['  A\u0301da ', 'athlete@example.test', 'A\u0301'],
    [undefined, 'ęwa@example.test', 'Ę'],
    ['  ', '1athlete@example.test', 'A'],
    [null, '123@example.test', ''],
  ])('selects Google initials or falls back to the email name', (name, email, initials) => {
    expect(profileInitials(name, email)).toBe(initials)
  })
})
