export type WelcomeIntroMode = 'long' | 'short' | 'static'
export type WelcomeIntroEnding = 'cards' | 'phone'

// WCAG 2.2.2: movement that starts on its own and lasts longer than five seconds needs a pause control.
export const WELCOME_INTRO_MAX_MS = 5_000

// A welcome screen mounted this soon after another one is a route change inside the auth area
// (login, registration, password reset), not a new visit.
const CONTINUATION_WINDOW_MS = 1_500

export function chooseWelcomeIntroMode({ reducedMotion, seenBefore, continuesAuthScreen }: {
  reducedMotion: boolean
  seenBefore: boolean
  continuesAuthScreen: boolean
}): WelcomeIntroMode {
  if (reducedMotion || continuesAuthScreen) return 'static'
  return seenBefore ? 'short' : 'long'
}

export function createWelcomeIntroSession() {
  // React renders the next route's screen before the previous one unmounts, so a screen that is
  // still mounted also means the person is moving within the auth area.
  let mounted = 0
  let lastUnmountAt = Number.NEGATIVE_INFINITY
  return {
    continuesAuthScreen: (now: number) => mounted > 0 || now - lastUnmountAt < CONTINUATION_WINDOW_MS,
    recordMount: () => { mounted += 1 },
    recordUnmount: (now: number) => {
      mounted = Math.max(0, mounted - 1)
      lastUnmountAt = now
    },
  }
}

export interface WelcomeIntroTimeline {
  /** Playback rate of the ignition (cuts assembling into the mark). */
  igniteRate: number
  /** The big mark flies into the header mark. */
  flyAt: number
  flyMs: number
  /** The round (stopwatch in the long intro, plan and progress in the short one) starts. */
  roundAt: number
  /** Countdown steps after roundAt. */
  countdown: { at: number; text: string }[]
  /** Wide stage only: the phone rises instead of the cards. */
  phoneRiseAt: number | null
  phoneRiseMs: number
  phoneProgressAt: number | null
  total: number
}

export function getWelcomeIntroTimeline(mode: 'long' | 'short', ending: WelcomeIntroEnding): WelcomeIntroTimeline {
  if (mode === 'long') {
    return {
      igniteRate: 1,
      flyAt: 1_300,
      flyMs: 450,
      roundAt: 1_450,
      countdown: [{ at: 450, text: '0:02' }, { at: 900, text: '0:01' }, { at: 1_350, text: '0:00' }],
      phoneRiseAt: ending === 'phone' ? 3_050 : null,
      phoneRiseMs: 600,
      phoneProgressAt: ending === 'phone' ? 4_150 : null,
      total: ending === 'phone' ? 4_600 : 4_480,
    }
  }
  return {
    igniteRate: 1.6,
    flyAt: 700,
    flyMs: 360,
    roundAt: 920,
    countdown: [],
    phoneRiseAt: ending === 'phone' ? 920 : null,
    phoneRiseMs: 520,
    phoneProgressAt: null,
    total: ending === 'phone' ? 1_520 : 1_880,
  }
}
