import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import './overflowMenu.css'

interface OverflowMenuProps {
  /** Accessible name of the trigger and the menu, e.g. „Więcej opcji”. */
  label: string
  /** Lets the owner return focus to the trigger after a dialog opened from the menu closes. */
  triggerRef?: RefObject<HTMLButtonElement | null>
  /** Elements with role="menuitem" and tabIndex={-1}. Choosing one closes the menu. */
  children: ReactNode
}

/** The ⋯ menu used in screen headers. */
export function OverflowMenu({ label, triggerRef, children }: OverflowMenuProps) {
  const [open, setOpen] = useState(false)
  const controls = useRef<HTMLDivElement>(null)
  const ownTrigger = useRef<HTMLButtonElement>(null)
  const trigger = triggerRef ?? ownTrigger
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus()
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !controls.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [open])

  function closeMenu() {
    trigger.current?.focus()
    setOpen(false)
  }

  // Choosing an item closes the menu. Focus goes back to the trigger unless the item moved it (e.g. into a dialog).
  function handleMenuClick(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element) || !event.target.closest('[role="menuitem"]')) return
    if (menu.current?.contains(document.activeElement)) trigger.current?.focus()
    setOpen(false)
  }

  function handleMenuKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) return
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
      }
      closeMenu()
      return
    }
    if (event.key === ' ' && event.target instanceof HTMLAnchorElement && event.target.role === 'menuitem') {
      event.preventDefault()
      event.target.click()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !menu.current) return
    event.preventDefault()
    const items = [...menu.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')]
    const index = items.findIndex((item) => item === document.activeElement)
    if (event.key === 'Home') items[0]?.focus()
    else if (event.key === 'End') items.at(-1)?.focus()
    else if (event.key === 'ArrowDown') items[(index + 1) % items.length]?.focus()
    else items[index <= 0 ? items.length - 1 : index - 1]?.focus()
  }

  return (
    <div ref={controls} className="relative" onKeyDown={handleMenuKeys}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
      <button type="button" ref={trigger} aria-label={label} aria-haspopup="menu"
        aria-expanded={open} aria-controls={open ? menuId : undefined}
        className="overflow-menu-trigger grid size-11 place-items-center rounded-sm border border-transparent hover:bg-elevated"
        onClick={() => setOpen(!open)}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {open && (
        <div id={menuId} ref={menu} role="menu" aria-label={label} onClick={handleMenuClick}
          className="overflow-menu absolute end-0 top-full z-20 mt-1 rounded-sm border border-bd bg-surface p-1">
          {children}
        </div>
      )}
    </div>
  )
}
