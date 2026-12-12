import { useLayoutEffect, useRef } from 'react'

const invalidSelector = '[aria-invalid="true"]:not(:disabled)'
const controls = 'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [role="slider"]'

export function useInvalidFieldFocus<T extends HTMLElement>() {
  const form = useRef<T>(null)
  const pending = useRef(false)

  useLayoutEffect(() => {
    if (!pending.current) return
    pending.current = false
    const invalid = form.current?.querySelector<HTMLElement>(invalidSelector)
    if (!invalid) return
    const target = invalid.querySelector<HTMLElement>(invalidSelector)
      ?? invalid.querySelector<HTMLElement>(controls)
      ?? invalid
    target.focus()
  })

  return { form, requestInvalidFieldFocus: () => { pending.current = true } }
}
