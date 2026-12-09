import { BrandMark } from '@/components/brand/BrandMark'
import { brandLabels } from '@/components/brand/brandLabels'
import { layoutLabels } from '@/components/layout/layoutLabels'
import { primaryNavigationItems } from '@/components/layout/navigationConfig'
import { NavigationLink } from '@/components/layout/NavigationLink'

export function DesktopNavigation() {
  return (
    <nav
      aria-label={layoutLabels.mainNavigation}
      className="hidden w-56 shrink-0 border-r border-bd bg-surface md:flex md:min-h-dvh md:flex-col md:px-3 md:py-6"
    >
      <p className="mb-7 flex items-center gap-2.5 px-3 font-display text-[13px] font-extrabold uppercase leading-none tracking-[0.12em] text-ink">
        <BrandMark className="h-6 w-auto shrink-0" />
        {brandLabels.appName}
      </p>
      <p className="mb-4 px-3 font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-faint">
        {layoutLabels.navigationHeading}
      </p>
      <div className="flex flex-col gap-1">
        {primaryNavigationItems.map((item) => (
          <NavigationLink key={item.id} item={item} variant="desktop" />
        ))}
      </div>
    </nav>
  )
}
