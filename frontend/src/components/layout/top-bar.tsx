import { PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { useLocation } from 'react-router'
import { Avatar } from '@/components/ui/avatar'
import { Kbd } from '@/components/ui/feedback'
import { MOD_KEY } from '@/lib/platform'
import { toggleSidebar, useSidebarOpen } from '@/lib/sidebar-state'
import { useMe } from '@/queries/auth'
import { FontPicker } from './font-picker'
import { NAV_ITEMS } from './nav'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'

/** Desktop top navbar: where you are, search, text style and the account menu. */
export function TopBar({ onSearch }: { onSearch: () => void }) {
  const me = useMe().data
  const open = useSidebarOpen()
  const { pathname } = useLocation()
  const current = NAV_ITEMS.find((i) => pathname.startsWith(i.to))

  return (
    <header className="sticky top-0 z-20 hidden print:!hidden h-16 items-center gap-4 border-b border-white/60 glass-bar px-8 shadow-[0_1px_0_rgb(15_23_42/0.05)] lg:flex">
      <button
        type="button"
        onClick={toggleSidebar}
        aria-label={open ? 'Close sidebar' : 'Open sidebar'}
        title={open ? 'Close sidebar' : 'Open sidebar'}
        className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        {open ? <PanelLeftClose className="size-5" /> : <PanelLeftOpen className="size-5" />}
      </button>
      <div className="flex min-w-0 items-center gap-2.5">
        {current && <current.icon className="size-5 text-primary" />}
        <h2 className="truncate text-base font-semibold tracking-tight">{current?.label ?? 'Garage Follow-up'}</h2>
      </div>

      <button
        type="button"
        onClick={onSearch}
        className="ml-auto flex h-10 w-80 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm text-subtle shadow-card transition-colors hover:border-border-strong hover:text-muted-foreground"
      >
        <Search className="size-4" />
        Search customers, vehicles…
        <span className="ml-auto flex gap-1">
          <Kbd>{MOD_KEY}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>

      <FontPicker />
      <ThemeToggle />

      <UserMenu>
        <button type="button" className="rounded-full" aria-label="Account menu">
          <Avatar name={me?.full_name ?? '?'} size="sm" />
        </button>
      </UserMenu>
    </header>
  )
}
