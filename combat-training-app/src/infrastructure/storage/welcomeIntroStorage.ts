import * as z from 'zod/mini'

// Device-level flag: the long welcome intro plays once per device, later visits get the short one.
export const WELCOME_INTRO_STORAGE_KEY = 'combat-training.welcomeIntro'

const schema = z.literal('seen')

export function readWelcomeIntroSeen(): boolean {
  try {
    return schema.safeParse(localStorage.getItem(WELCOME_INTRO_STORAGE_KEY)).success
  } catch {
    return false
  }
}

export function markWelcomeIntroSeen(): void {
  try {
    localStorage.setItem(WELCOME_INTRO_STORAGE_KEY, 'seen')
  } catch {
    // Without storage every visit counts as the first one, which only means the longer intro.
  }
}
