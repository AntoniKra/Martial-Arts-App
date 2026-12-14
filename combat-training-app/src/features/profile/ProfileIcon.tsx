import { NavProfileIcon, NavProgressIcon } from '@/components/layout/NavIcons'
import type { ReactNode } from 'react'

const paths = {
  weight: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 11a4 4 0 0 1 8 0m-4 0 2-2" /></>,
  wellbeing: <path d="M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z" />,
  training: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 1.5M9 2h6m-3 0v3" /></>,
  appearance: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
  health: <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-3-10 2 2 4-4" />,
  data: <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h8" />,
  sound: <path d="M11 5 6 9H2v6h4l5 4Zm4.5 3.5a5 5 0 0 1 0 7m3.5-10.5a10 10 0 0 1 0 14" />,
} satisfies Record<string, ReactNode>

export type ProfileIconName = keyof typeof paths | 'account' | 'statistics'

export function ProfileIcon({ name, size = 14 }: { name: ProfileIconName; size?: number }) {
  if (name === 'account') return <NavProfileIcon size={size} />
  if (name === 'statistics') return <NavProgressIcon size={size} />
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export function ProfileCardTitle({ icon, children }: { icon?: ProfileIconName; children: ReactNode }) {
  return <span className="profile-card-title font-display text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
    {icon && <ProfileIcon name={icon} />}{children}
  </span>
}
