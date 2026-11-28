import { useEffect, useId, useRef } from 'react'
import { Button } from '@/components/ui/Button'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { exerciseLabels as labels } from './exerciseLabels'

export function ExerciseDeleteDialog({ name, busy, blocked, error, onCancel, onConfirm }: {
  name: string; busy: boolean; blocked: boolean; error: boolean; onCancel: () => void; onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    cancel.current?.focus()
    return () => element?.close()
  }, [])

  function dismiss() {
    dialog.current?.close()
    onCancel()
  }

  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
    className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-sm space-y-4 overflow-y-auto rounded-sm border border-bd bg-surface p-5 text-ink backdrop:bg-bg/80"
    onCancel={(event) => { event.preventDefault(); if (!busy) dismiss() }}>
    <h2 id={titleId} className="font-display text-lg font-bold">{labels.confirmDelete}</h2>
    <p id={descriptionId} className="text-sm text-muted wrap-anywhere">{name}</p>
    {error && <p role="alert" className="text-sm text-crimson-ink">{labels.error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button variant="danger" disabled={busy || blocked} onClick={onConfirm}>{labels.confirmDelete}</Button>
      <button ref={cancel} type="button" className={getButtonClassName({ variant: 'secondary', disabled: busy })}
        disabled={busy} onClick={dismiss}>{labels.cancel}</button>
    </div>
  </dialog>
}
