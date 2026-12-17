// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { workoutPlayerLabels as labels } from '../workoutPlayerLabels'
import { InterruptedWorkoutDialog } from './InterruptedWorkoutDialog'

let container: HTMLDivElement
let root: Root

beforeAll(() => {
  // jsdom exposes the open attribute but does not implement dialog methods.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
  })
})

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function renderDialog(onSave: () => Promise<void> = () => Promise.resolve()) {
  const handlers = { onSave: vi.fn(onSave), onDiscard: vi.fn(), onLater: vi.fn() }
  act(() => root.render(createElement(InterruptedWorkoutDialog, {
    planName: 'Worek', lastSeenAt: Date.parse('2026-11-08T10:03:10.000Z'), ...handlers,
  })))
  return handlers
}

function buttons() {
  return [...container.querySelectorAll('button')]
}

function button(name: string) {
  const match = buttons().find((element) => element.textContent === name)
  if (!match) throw new Error(`Missing button ${name}`)
  return match
}

function cancel() {
  const event = new Event('cancel', { cancelable: true })
  act(() => { container.querySelector('dialog')?.dispatchEvent(event) })
  return event
}

describe('interrupted workout dialog', () => {
  it('offers save, discard and a secondary deferral described by its hint, in that order', () => {
    renderDialog()
    expect(buttons().map(({ textContent }) => textContent)).toEqual([labels.saveInterrupted, labels.discard, labels.decideLater])
    const later = button(labels.decideLater)
    expect(later.className).toContain('bg-elevated')
    expect(later.className).toContain('min-h-14')
    const hint = document.getElementById(later.getAttribute('aria-describedby') ?? '')
    expect(hint?.textContent).toBe(labels.decideLaterHint)
    expect(hint?.className).toContain('text-muted')
  })

  it('defers without saving or discarding', () => {
    const handlers = renderDialog()
    act(() => button(labels.decideLater).click())
    expect(handlers.onLater).toHaveBeenCalledOnce()
    expect(handlers.onSave).not.toHaveBeenCalled()
    expect(handlers.onDiscard).not.toHaveBeenCalled()
  })

  it('treats Escape like the deferral and keeps the native dialog from closing itself', () => {
    const handlers = renderDialog()
    expect(cancel().defaultPrevented).toBe(true)
    expect(handlers.onLater).toHaveBeenCalledOnce()
    expect(handlers.onSave).not.toHaveBeenCalled()
    expect(handlers.onDiscard).not.toHaveBeenCalled()
  })

  it('ignores Escape and disables the deferral while the partial entry is being saved', () => {
    const handlers = renderDialog(() => new Promise<void>(() => {}))
    act(() => button(labels.saveInterrupted).click())
    expect(button(labels.decideLater).disabled).toBe(true)
    expect(cancel().defaultPrevented).toBe(true)
    expect(handlers.onLater).not.toHaveBeenCalled()
  })

  it('keeps keyboard focus inside the dialog across all three actions', () => {
    renderDialog()
    const save = button(labels.saveInterrupted)
    const later = button(labels.decideLater)
    expect(document.activeElement).toBe(save)
    act(() => { save.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })) })
    expect(document.activeElement).toBe(later)
    act(() => { later.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })) })
    expect(document.activeElement).toBe(save)
  })
})
