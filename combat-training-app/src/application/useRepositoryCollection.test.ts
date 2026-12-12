import { expect, it, vi } from 'vitest'
import { mountHook } from '@/test/mountHook'
import type { RepositorySnapshot } from './repositorySubscription'
import { useRepositoryCollection } from './useRepositoryCollection'

vi.mock('react', async () => ({ ...(await import('@/test/mountHook')).mockReactHooks }))

function source() {
  const unsubscribe = vi.fn()
  const subscribe = vi.fn((_change: (snapshot: RepositorySnapshot<string>) => void, _error: (cause: unknown) => void) => unsubscribe)
  return { subscribe, unsubscribe }
}

function snapshot(items: string[], fromCache: boolean): RepositorySnapshot<string> {
  return { items, fromCache, pendingIds: new Set<string>(), hasPendingWrites: false, invalidDocumentIds: [] }
}

it('keeps a confirmed collection complete on later cache snapshots and retains data after an error', () => {
  const repo = source()
  const hook = mountHook(useRepositoryCollection<string>, repo)
  const [change, error] = repo.subscribe.mock.calls[0]
  expect(hook.result().status).toBe('loading')
  change(snapshot(['cached'], true))
  expect(hook.result()).toMatchObject({ status: 'ready', complete: false })
  change(snapshot(['confirmed'], false))
  change({ ...snapshot(['pending'], true), hasPendingWrites: true, pendingIds: new Set(['pending']) })
  error(new Error('Listener failed'))
  expect(hook.result()).toMatchObject({ status: 'error', complete: true, items: ['pending'], hasPendingWrites: true, pendingIds: new Set(['pending']) })
})

it('unsubscribes on retry and source change, clearing the prior result each time', () => {
  const first = source()
  const second = source()
  const hook = mountHook(useRepositoryCollection<string>, first, 0)
  first.subscribe.mock.calls[0][0](snapshot(['first'], false))

  hook.render(first, 1)
  expect(first.unsubscribe).toHaveBeenCalledTimes(1)
  expect(first.subscribe).toHaveBeenCalledTimes(2)
  expect(hook.result()).toMatchObject({ status: 'loading', items: [] })
  first.subscribe.mock.calls[1][0](snapshot(['retried'], true))
  expect(hook.result()).toMatchObject({ status: 'ready', complete: false, items: ['retried'] })

  hook.render(second, 1)
  expect(first.unsubscribe).toHaveBeenCalledTimes(2)
  expect(hook.result()).toMatchObject({ status: 'loading', items: [] })
  second.subscribe.mock.calls[0][0](snapshot(['second'], false))
  expect(hook.result()).toMatchObject({ status: 'ready', complete: true, items: ['second'] })
})
