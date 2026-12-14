import type { ReactNode } from 'react'
import { ProfileCardTitle, type ProfileIconName } from './ProfileIcon'

export function ProfileSettingsSection({ title, id, icon, divided, children }: {
  title: string; id?: string; icon: ProfileIconName; divided?: boolean; children: ReactNode
}) {
  return <section id={id} aria-label={title} className={`profile-card scroll-mt-4 ${divided ? 'profile-card-divided' : 'profile-card-body'}`}>
    <h2><ProfileCardTitle icon={icon}>{title}</ProfileCardTitle></h2>
    {children}
  </section>
}
