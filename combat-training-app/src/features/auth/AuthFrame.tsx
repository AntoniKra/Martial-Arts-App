import type { PropsWithChildren } from 'react'
import { ScreenHeader } from '@/components/ScreenHeader'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { authLabels } from './authLabels'

export function AuthFrame({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <div className="min-h-dvh bg-bg px-4 py-6 text-ink safe-area-pt">
      <main className="motion-controls mx-auto w-full max-w-md border border-bd bg-surface p-6 [&>header]:mb-3">
        <ScreenHeader layout="expanded" eyebrow={title === authLabels.brand ? undefined : authLabels.brand}
          title={title} action={<ThemeToggle />} />
        {children}
      </main>
    </div>
  )
}
