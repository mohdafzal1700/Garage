import { ChevronsUpDown, Plus, Search, UserRoundPlus } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/avatar'
import { APP_NAME, LogoMark } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/feedback'
import { Tooltip } from '@/components/ui/menu'
import { useActions } from '@/features/actions/context'
import { IS_DEMO } from '@/lib/api/client'
import { MOD_KEY } from '@/lib/platform'
import { useSidebarOpen } from '@/lib/sidebar-state'
import { cn } from '@/lib/utils'
import { useMe } from '@/queries/auth'
import { useJobCardCounts, useToday } from '@/queries/operations'
import { useVoiceOverview } from '@/queries/voice'
import { useWaOverview } from '@/queries/whatsapp'
import { NAV_ITEMS } from './nav'
import { UserMenu } from './user-menu'

export function Sidebar({ onSearch }: { onSearch: () => void }) {
  const me = useMe().data
  const today = useToday().data
  const counts = useJobCardCounts().data
  const wa = useWaOverview().data
  const voice = useVoiceOverview().data
  const actions = useActions()
  const navigate = useNavigate()
  const isOwner = me?.role === 'owner'
  const open = useSidebarOpen()

  const badges: Record<string, number | undefined> = {
    '/today': today ? today.overdue.length + today.callbacks.length : undefined,
    '/job-cards': counts ? counts.open + counts.in_progress : undefined,
    '/whatsapp': wa?.unread_replies,
    '/voice': voice?.booking_requests,
  }

  const row = (collapsed: boolean) =>
    cn(
      'group relative flex h-12 items-center rounded-xl text-[1.0625rem] font-medium transition-colors',
      collapsed ? 'justify-center' : 'gap-3 px-3.5',
    )
  const c = !open

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden flex-col print:!hidden border-r border-white/60 glass-bar shadow-[1px_0_0_rgb(15_23_42/0.05)] transition-[width] duration-300 ease-out lg:flex',
        open ? 'w-80' : 'w-24',
      )}
    >
      <div className={cn('flex h-16 shrink-0 items-center gap-3', c ? 'justify-center' : 'px-5')}>
        <LogoMark className="size-9 shrink-0" />
        {!c && (
          <div className="min-w-0">
            <p className="truncate text-[0.9375rem] font-semibold tracking-tight">{APP_NAME}</p>
            <p className="truncate text-xs text-muted-foreground">{me?.business.name}</p>
          </div>
        )}
      </div>

      <div className="px-3 pt-2">
        <Tooltip content={c ? 'Search' : undefined} side="right">
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search"
            className={cn(
              'flex h-10 w-full items-center rounded-xl border border-border bg-surface text-sm text-subtle shadow-card transition-colors hover:border-border-strong hover:text-muted-foreground',
              c ? 'justify-center' : 'gap-2 px-3',
            )}
          >
            <Search className="size-4" />
            {!c && (
              <>
                Search…
                <span className="ml-auto flex gap-1">
                  <Kbd>{MOD_KEY}</Kbd>
                  <Kbd>K</Kbd>
                </span>
              </>
            )}
          </button>
        </Tooltip>
      </div>

      <nav className="mt-5 flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
        {c ? (
          <span className="mx-3 mb-2 block h-px bg-border" aria-hidden />
        ) : (
          <p className="px-3 pb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-subtle">Workspace</p>
        )}
        {NAV_ITEMS.filter((item) => !item.ownerOnly || isOwner).map((item) => (
          <Tooltip key={item.to} content={c ? item.label : undefined} side="right">
            <div>
            <NavLink
              to={item.to}
              aria-label={item.label}
              className={({ isActive }) =>
                cn(
                  row(c),
                  isActive
                    ? 'bg-surface text-foreground shadow-card ring-1 ring-border'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className={cn('size-[1.375rem]', isActive ? 'text-primary' : 'text-subtle group-hover:text-muted-foreground')} />
                  {!c && item.label}
                  {badges[item.to] !== undefined && badges[item.to]! > 0 &&
                    (c ? (
                      <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-rose-500 ring-2 ring-white" />
                    ) : (
                      <span
                        className={cn(
                          'ml-auto min-w-6 rounded-full px-1.5 py-0.5 text-center text-[0.6875rem] font-semibold tabular-nums',
                          item.to === '/today'
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            : item.to === '/whatsapp' || item.to === '/voice'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {badges[item.to]}
                      </span>
                    ))}
                </>
              )}
            </NavLink>
            </div>
          </Tooltip>
        ))}

        {c ? (
          <span className="mx-3 my-3 block h-px bg-border" aria-hidden />
        ) : (
          <p className="px-3 pb-2 pt-6 text-[0.6875rem] font-semibold uppercase tracking-wider text-subtle">Quick add</p>
        )}
        <Tooltip content={c ? 'Customer & vehicle' : undefined} side="right">
          <button
            type="button"
            aria-label="Customer & vehicle"
            onClick={() => navigate('/customers/new')}
            className={cn(row(c), 'w-full text-muted-foreground hover:bg-muted/70 hover:text-foreground')}
          >
            <UserRoundPlus className="size-[1.375rem] text-subtle" /> {!c && 'Customer & vehicle'}
          </button>
        </Tooltip>
        <Tooltip content={c ? 'Job card' : undefined} side="right">
          <button
            type="button"
            aria-label="New job card"
            onClick={() => actions.newJobCard()}
            className={cn(row(c), 'w-full text-muted-foreground hover:bg-muted/70 hover:text-foreground')}
          >
            <Plus className="size-[1.375rem] text-subtle" /> {!c && 'Job card'}
          </button>
        </Tooltip>
      </nav>

      <div className="space-y-3 p-3">
        {IS_DEMO && !c && (
          <div className="rounded-2xl border border-dashed border-primary/30 bg-primary-soft/50 px-3.5 py-3">
            <p className="text-xs font-semibold text-primary-soft-foreground">Demo mode</p>
            <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-muted-foreground">
              Sample data lives in this browser. Calls and WhatsApp are simulated.
            </p>
          </div>
        )}
        <UserMenu align="start">
          <Button variant="ghost" className={cn('h-auto w-full rounded-2xl py-2 text-left', c ? 'justify-center px-0' : 'justify-start gap-3 px-2.5')}>
            <Avatar name={me?.full_name ?? '?'} size="sm" />
            {!c && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{me?.full_name}</span>
                  <span className="block truncate text-xs font-normal">{isOwner ? 'Owner' : 'Front desk'}</span>
                </span>
                <ChevronsUpDown className="text-subtle" />
              </>
            )}
          </Button>
        </UserMenu>
      </div>
    </aside>
  )
}
