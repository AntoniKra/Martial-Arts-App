import { createElement, createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { WelcomeIntro } from './WelcomeIntro'

const render = (mode: 'long' | 'short' | 'static') =>
  renderToStaticMarkup(createElement(WelcomeIntro, { mode, headerMark: createRef<HTMLElement>() }))

it('is decoration that screen readers skip, with the mode exposed for tests', () => {
  const html = render('long')
  expect(html).toMatch(/^<div class="welcome-intro is-long" data-mode="long" aria-hidden="true">/)
  expect(html).not.toMatch(/<button|<a |tabindex/)
})

it('starts the long intro with the ignition and the stopwatch at 0:03', () => {
  const html = render('long')
  expect(html).toContain('class="wi-ignite"')
  expect(html).toContain('0:03</span>')
  expect(html).toMatch(/class="wi-slide is-timer is-current"/)
})

it('shows the final frame without the ignition when nothing moves', () => {
  const html = render('static')
  expect(html).not.toContain('wi-ignite')
  expect(html).toMatch(/class="wi-slide is-progress is-current"/)
})

it('loads the phone screens lazily, so narrow screens never download them', () => {
  const images = render('short').match(/<img [^>]+>/g) ?? []
  expect(images).toHaveLength(4)
  for (const image of images) {
    expect(image).toContain('loading="lazy"')
    expect(image).toContain('alt=""')
    expect(image).toMatch(/src="\/welcome\/(timer|progress)-(dark|light)\.webp"/)
  }
})
