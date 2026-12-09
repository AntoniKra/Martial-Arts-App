import { readFileSync } from 'node:fs'
import { createElement, createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LazyWelcomeIntro } from './LazyWelcomeIntro'

it('leaves the intro out of the first frame, so the copy and buttons paint without waiting for it', () => {
  for (const mode of ['long', 'short', 'static'] as const) {
    const html = renderToStaticMarkup(createElement(LazyWelcomeIntro, { mode, headerMark: createRef<HTMLElement>(), onUnavailable() {} }))
    expect(html).toBe('')
  }
})

it('keeps the intro code out of the start bundle', () => {
  // A static import from the auth frame would pull the intro (and its CSS) back into the main bundle.
  for (const file of ['../AuthFrame.tsx', './LazyWelcomeIntro.tsx']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    expect(source).not.toMatch(/import\s[^;]*from\s+'\.\/(welcome-intro\/)?WelcomeIntro'/)
  }
})
