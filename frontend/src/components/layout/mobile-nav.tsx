import { ChartColumn, ClipboardList, ListTodo, MessagesSquare, Plus, Search, UserRoundPlus, UsersRound, Wrench } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/avatar'
import { LogoMark } from '@/components/ui/brand'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/menu'
import { useActions } from '@/features/actions/context'
import { IS_DEMO } from '@/lib/api/client'
import { cn } from '@/lib/utils'
import { useMe } from '@/queries/auth'
import { useToday } from '@/queries/operations'
import { useWaOverview } from '@/queries/whatsapp'
import { FontPicker } from './font-picker'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'

export function MobileTopBar({ onSearch }: { onSearch: () => void }) {
  const me = useMe().data
  const unread = useWaOverview().data?.unread_replies ?? 0
  return (
    <header className="safe-top sticky top-0 z-30 border-b border-white/60 glass-bar shadow-[0_1px_0_rgb(15_23_42/0.05)] lg:hidden">
      <div className="flex h-14 items-center gap-3 px-4">
        <LogoMark className="size-8" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-tight">{me?.business.name}</p>
          <p className="truncate text-[0.6875rem] text-muted-foreground">
            {IS_DEMO ? 'Demo data' : me?.role === 'owner' ? 'Owner' : 'Front desk'}
          </p>
        </div>
        <button
          type="button"
          onClick={onSearch}
          className="grid size-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          aria-label="Search"
        >
          <Search className="size-5" />
        </button>
        <NavLink
          to="/whatsapp"
          className="relative grid size-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          aria-label="WhatsApp"
        >
          <MessagesSquare className="size-5" />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />}
        </NavLink>
        <FontPicker />
        <ThemeToggle />
        <UserMenu>
          <button type="button" className="rounded-full" aria-label="Account menu">
            <Avatar name={me?.full_name ?? '?'} size="sm" />
          </button>
        </UserMenu>
      </div>
    </header>
  )
}

export function BottomNav({ onSearch }: { onSearch: () => void }) {
  const me = useMe().data
  const today = useToday().data
  const actions = useActions()
  const navigate = useNavigate()
  const isOwner = me?.role === 'owner'
  const due = today ? today.overdue.length + today.callbacks.length : 0

  const item = 'relative flex flex-1 flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[0.6875rem] font-medium transition-colors'
  const cls = ({ isActive }: { isActive: boolean }) => cn(item, isActive ? 'text-primary' : 'text-muted-foreground')

  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/60 glass-bar shadow-[0_-1px_0_rgb(15_23_42/0.05)] lg:hidden"
      aria-label="Main"
    >
      <div className="mx-auto flex max-w-md items-stretch px-2">
        <NavLink to="/today" className={cls}>
          <span className="relative">
            <ListTodo className="size-[1.375rem]" />
            {due > 0 && (
              <span className="absolute -right-2.5 -top-1.5 min-w-4.5 rounded-full bg-rose-500 px-1 text-center text-[0.625rem] font-bold leading-4.5 text-white ring-2 ring-white">
                {due}
              </span>
            )}
          </span>
          Today
        </NavLink>
        <NavLink to="/customers" className={cls}>
          <UsersRound className="size-[1.375rem]" />
          Customers
        </NavLink>

        <div className="flex flex-1 items-start justify-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="-mt-5 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-glow ring-4 ring-white/80 transition-transform active:scale-95"
                aria-label="Add new"
              >
                <Plus className="size-6" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="center" sideOffset={10} className="w-56">
              <DropdownMenuItem onSelect={() => navigate('/customers/new')}>
                <UserRoundPlus /> Customer & vehicle
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.newJobCard()}>
                <Wrench /> Job card
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <NavLink to="/job-cards" className={cls}>
          <ClipboardList className="size-[1.375rem]" />
          Jobs
        </NavLink>
        {isOwner ? (
          <NavLink to="/reports" className={cls}>
            <ChartColumn className="size-[1.375rem]" />
            Reports
          </NavLink>
        ) : (
          <button type="button" onClick={onSearch} className={cn(item, 'text-muted-foreground')}>
            <Search className="size-[1.375rem]" />
            Search
          </button>
        )}
      </div>
    </nav>
  )
}
