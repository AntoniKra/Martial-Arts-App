import { describe, expect, it } from 'vitest'
import { chooseWelcomeIntroMode, createWelcomeIntroSession, getWelcomeIntroTimeline, WELCOME_INTRO_MAX_MS } from './welcomeIntroMode'

describe('chooseWelcomeIntroMode', () => {
  it('plays the long intro on the first visit and the short one afterwards', () => {
    expect(chooseWelcomeIntroMode({ reducedMotion: false, seenBefore: false, continuesAuthScreen: false })).toBe('long')
    expect(chooseWelcomeIntroMode({ reducedMotion: false, seenBefore: true, continuesAuthScreen: false })).toBe('short')
  })

  it('shows the final frame with reduced motion', () => {
    expect(chooseWelcomeIntroMode({ reducedMotion: true, seenBefore: false, continuesAuthScreen: false })).toBe('static')
  })

  it('does not replay when the person only switches between login, registration and password reset', () => {
    expect(chooseWelcomeIntroMode({ reducedMotion: false, seenBefore: false, continuesAuthScreen: true })).toBe('static')
  })
})

describe('createWelcomeIntroSession', () => {
  it('treats a screen mounted right after another welcome screen as a continuation', () => {
    const session = createWelcomeIntroSession()
    expect(session.continuesAuthScreen(1_000)).toBe(false)
    session.recordUnmount(5_000)
    expect(session.continuesAuthScreen(5_400)).toBe(true)
  })

  it('treats a screen rendered while the previous one is still mounted as a continuation', () => {
    const session = createWelcomeIntroSession()
    session.recordMount()
    expect(session.continuesAuthScreen(1_000)).toBe(true)
  })

  it('plays again when the person comes back later, for example after signing out', () => {
    const session = createWelcomeIntroSession()
    session.recordMount()
    session.recordUnmount(5_000)
    expect(session.continuesAuthScreen(65_000)).toBe(false)
  })
})

describe('getWelcomeIntroTimeline', () => {
  it.each(['cards', 'phone'] as const)('keeps every %s sequence within five seconds (WCAG 2.2.2)', (ending) => {
    for (const mode of ['long', 'short'] as const) {
      const timeline = getWelcomeIntroTimeline(mode, ending)
      expect(timeline.total).toBeLessThanOrEqual(WELCOME_INTRO_MAX_MS)
      expect(timeline.flyAt + timeline.flyMs).toBeLessThan(timeline.total)
      expect(timeline.roundAt).toBeGreaterThanOrEqual(timeline.flyAt)
    }
  })

  it('makes the later visits clearly shorter than the first one', () => {
    for (const ending of ['cards', 'phone'] as const) {
      expect(getWelcomeIntroTimeline('short', ending).total).toBeLessThan(2_000)
      expect(getWelcomeIntroTimeline('long', ending).total).toBeGreaterThan(4_000)
    }
  })

  it('counts the round down only in the long intro', () => {
    expect(getWelcomeIntroTimeline('long', 'cards').countdown.map((step) => step.text)).toEqual(['0:02', '0:01', '0:00'])
    expect(getWelcomeIntroTimeline('short', 'cards').countdown).toEqual([])
  })

  it('switches the phone from the timer to progress only in the long intro', () => {
    expect(getWelcomeIntroTimeline('long', 'phone').phoneProgressAt).not.toBeNull()
    expect(getWelcomeIntroTimeline('short', 'phone').phoneProgressAt).toBeNull()
    expect(getWelcomeIntroTimeline('long', 'cards').phoneRiseAt).toBeNull()
  })
})
