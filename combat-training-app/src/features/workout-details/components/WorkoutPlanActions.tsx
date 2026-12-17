import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { profileTrainingSettingsRoute } from '@/features/profile/profileRoutes'
import { Button } from '@/components/ui/Button'
import { OverflowMenu } from '@/components/ui/OverflowMenu'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { workoutPlanLabels as labels } from '@/features/workouts/workoutPlanLabels'

interface WorkoutPlanActionsProps {
  planName: string
  editPath: string
  onDelete: () => Promise<void>
}

const iconPaths = {
  edit: 'm14 5 5 5M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20Z',
  settings: 'M4 6h6m4 0h6M4 12h11m4 0h1M4 18h2m4 0h10M10 4v4m5 2v4M6 16v4',
  delete: 'M3 6h18M9 6V4h6v2m4 0-1 14H6L5 6m5 4v6m4-6v6',
}

function ActionIcon({ kind }: { kind: keyof typeof iconPaths }) {
  return (
    <svg aria-hidden="true" className="shrink-0" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[kind]} />
    </svg>
  )
}

export function WorkoutPlanActions({ planName, editPath, onDelete }: WorkoutPlanActionsProps) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState(false)
  const inFlightRef = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const titleId = useId()
  const warningId = useId()

  useEffect(() => {
    if (!confirming) return
    const element = dialog.current
    element?.showModal()
    cancelButton.current?.focus()
    return () => element?.close()
  }, [confirming])

  function dismissDialog() {
    if (inFlightRef.current) return
    dialog.current?.close()
    setConfirming(false)
    setError(false)
    trigger.current?.focus({ preventScroll: true })
  }

  async function handleDelete() {
    if (inFlightRef.current) return
    inFlightRef.current = true
    setDeleting(true)
    setError(false)

    try {
      await onDelete()
    } catch {
      setError(true)
      requestAnimationFrame(() => errorRef.current?.focus())
    } finally {
      inFlightRef.current = false
      setDeleting(false)
    }
  }

  return (
    <>
      <OverflowMenu label={labels.moreOptions} triggerRef={trigger}>
        <Link role="menuitem" tabIndex={-1} to={editPath}>
          <ActionIcon kind="edit" />{labels.edit}
        </Link>
        <Link role="menuitem" tabIndex={-1} to={profileTrainingSettingsRoute}>
          <ActionIcon kind="settings" />{labels.trainingSettings}
        </Link>
        <div role="separator" className="mx-1.5 my-1 border-t border-bd" />
        <button type="button" role="menuitem" tabIndex={-1} className="text-crimson-ink" onClick={() => setConfirming(true)}>
          <ActionIcon kind="delete" />{labels.delete}
        </button>
      </OverflowMenu>
      {confirming && (
        <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={warningId} aria-busy={deleting}
          className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-[340px] space-y-3 overflow-y-auto rounded-sm border border-bd border-t-2 border-t-crimson bg-surface p-5 text-ink backdrop:bg-[var(--app-form-sheet-scrim)]"
          onCancel={(event) => { event.preventDefault(); dismissDialog() }}>
          <div className="flex items-center gap-2.5">
            <span className="grid size-[34px] shrink-0 place-items-center border border-crimson/40 bg-crimson/10 text-crimson-ink">
              <ActionIcon kind="delete" />
            </span>
            <h2 id={titleId} className="font-display text-lg leading-tight font-extrabold">{labels.confirmDelete}</h2>
          </div>
          <p className="border border-bd bg-elevated px-2.5 py-2 font-display text-[13px] font-bold wrap-anywhere">{planName}</p>
          <p id={warningId} className="text-[13.5px] leading-relaxed text-muted">{labels.deleteWarning}</p>
          {error && <p ref={errorRef} role="alert" tabIndex={-1} className="text-[13px]">{labels.deleteFailed}</p>}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button ref={cancelButton} type="button" disabled={deleting} onClick={dismissDialog}
              className={getButtonClassName({ variant: 'secondary', size: 'sm', disabled: deleting })}>
              {labels.cancel}
            </button>
            <Button variant="danger" size="sm" loading={deleting} onClick={() => { void handleDelete() }}>
              <span className="inline-flex items-center justify-center gap-1.5">
                {!deleting && <ActionIcon kind="delete" />}
                {deleting ? labels.deleting : labels.delete}
              </span>
            </Button>
          </div>
        </dialog>
      )}
    </>
  )
}
