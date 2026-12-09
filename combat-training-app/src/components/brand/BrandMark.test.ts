import { createElement, Fragment } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { BrandMark } from './BrandMark'

it('renders a decorative mark that screen readers skip', () => {
  const html = renderToStaticMarkup(createElement(BrandMark, { className: 'h-6 text-ink' }))
  expect(html).toMatch(/^<svg[^>]*aria-hidden="true"[^>]*focusable="false"/)
  expect(html).toContain('class="h-6 text-ink"')
  expect(html).not.toMatch(/<title|aria-label/)
  expect(html.match(/<path/g)).toHaveLength(3)
})

it('gives every mark its own gradient id, so two marks on one page do not share a gradient', () => {
  const html = renderToStaticMarkup(createElement(Fragment, null, createElement(BrandMark), createElement(BrandMark)))
  const ids = [...html.matchAll(/<linearGradient id="([^"]+)"/g)].map((match) => match[1])
  expect(ids).toHaveLength(2)
  expect(new Set(ids).size).toBe(2)
  for (const id of ids) {
    expect(id).toMatch(/^brand-mark-t-[a-zA-Z0-9_-]+$/)
    expect(html).toContain(`fill="url(#${id})"`)
  }
})
