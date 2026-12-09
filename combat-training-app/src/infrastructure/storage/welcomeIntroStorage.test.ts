import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { markWelcomeIntroSeen, readWelcomeIntroSeen, WELCOME_INTRO_STORAGE_KEY } from './welcomeIntroStorage'

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: vi.fn(() => null), setItem: vi.fn() })
})
afterEach(() => vi.unstubAllGlobals())

describe('welcome intro storage', () => {
  it('treats a device without the flag as a first visit', () => {
    expect(readWelcomeIntroSeen()).toBe(false)
    expect(localStorage.getItem).toHaveBeenCalledWith(WELCOME_INTRO_STORAGE_KEY)
  })

  it('reads the stored flag and writes it after the first intro', () => {
    markWelcomeIntroSeen()
    expect(localStorage.setItem).toHaveBeenCalledWith(WELCOME_INTRO_STORAGE_KEY, 'seen')
    vi.mocked(localStorage.getItem).mockReturnValue('seen')
    expect(readWelcomeIntroSeen()).toBe(true)
  })

  it.each(['', 'true', 'SEEN', '{}', ' seen'])('treats an unknown value %j as a first visit', (value) => {
    vi.mocked(localStorage.getItem).mockReturnValue(value)
    expect(readWelcomeIntroSeen()).toBe(false)
  })

  it('never throws when storage is blocked', () => {
    vi.mocked(localStorage.getItem).mockImplementation(() => { throw new Error('Storage blocked') })
    vi.mocked(localStorage.setItem).mockImplementation(() => { throw new Error('Quota exceeded') })
    expect(readWelcomeIntroSeen()).toBe(false)
    expect(() => markWelcomeIntroSeen()).not.toThrow()
  })
})
