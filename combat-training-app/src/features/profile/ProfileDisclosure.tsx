import { useId, type ReactNode } from 'react'
import { DisclosureChevron } from '@/components/ui/DisclosureChevron'
import { ProfileCardTitle, type ProfileIconName } from './ProfileIcon'

export function ProfileDisclosure({ id, title, summary, open, onToggle, icon, action, children }: {
  id?: string; title: string; summary: ReactNode; open: boolean; onToggle: () => void; icon?: ProfileIconName
  action?: ReactNode; children: ReactNode
}) {
  const contentId = useId()
  return <section id={id} aria-label={title} className="profile-card scroll-mt-4 border border-bd bg-surface">
    <div className={action ? 'profile-disclosure-head has-action' : 'profile-disclosure-head'}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={contentId} onClick={onToggle}
          className="profile-disclosure-button flex min-h-touch w-full items-center justify-between gap-4 p-4 text-left">
          <span className="min-w-0 space-y-2">
            <ProfileCardTitle icon={icon}>{title}</ProfileCardTitle>
            {summary != null && <span className="block text-sm font-normal text-ink">{summary}</span>}
          </span>
          <DisclosureChevron />
        </button>
      </h2>
      {action}
    </div>
    <div id={contentId} hidden={!open} className="space-y-4 border-t border-bd p-4">{children}</div>
  </section>
}
