import { afterEach, expect, it, vi } from 'vitest'
import { workoutDataLabels as labels } from '@/application/workoutDataLabels'
import { mountHook } from '@/test/mountHook'
import { WorkoutSaveStatus } from './WorkoutSaveStatus'

vi.mock('react', async () => ({ ...(await import('@/test/mountHook')).mockReactHooks }))

function mountStatus(initial: Parameters<typeof WorkoutSaveStatus>[0] = {}) {
  vi.useFakeTimers()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(0), 16))
  vi.stubGlobal('cancelAnimationFrame', clearTimeout)
  return mountHook(WorkoutSaveStatus, initial)
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps the same live region through saving, pending and confirmation', () => {
  const view = mountStatus()
  const region = view.result()
  expect(region).toMatchObject({ type: 'span', key: null, props: { role: 'status', className: 'sr-only', children: '' } })

  expect(view.render({ saving: true })).toMatchObject({ type: region.type, key: region.key, props: { role: 'status', children: labels.saving } })
  expect(view.render({ pending: true })).toMatchObject({ type: region.type, key: region.key, props: { role: 'status', children: labels.pending } })
  expect(view.render({})).toMatchObject({ type: region.type, key: region.key, props: { role: 'status', children: labels.saved } })
})

it('announces an already pending history entry after mounting, with its name', () => {
  const name = 'Trening A'
  const view = mountStatus({ name, pending: true, accepted: true })
  expect(view.result().props.children).toBe('')
  vi.advanceTimersByTime(32)
  expect(view.result().props.children).toBe(labels.namedSaveStatus(name, labels.pending))
  expect(view.render({ name }).props.children).toBe(labels.namedSaveStatus(name, labels.saved))
})

it('announces confirmation after navigation when the write is already synced', () => {
  const view = mountStatus({ accepted: true })
  expect(view.result().props.children).toBe('')
  vi.advanceTimersByTime(32)
  expect(view.result().props.children).toBe(labels.saved)
})

it('clears the announcement when the save fails', () => {
  const view = mountStatus({ saving: true })
  vi.advanceTimersByTime(32)
  expect(view.result().props.children).toBe(labels.saving)
  expect(view.render({ failed: true }).props.children).toBe('')
})
