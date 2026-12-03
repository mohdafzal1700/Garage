import { useQuery } from '@tanstack/react-query'
import { Command } from 'cmdk'
import { CornerDownLeft, LoaderCircle, Search, UserRoundPlus, Wrench } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useDeferredValue, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/avatar'
import { Plate } from '@/components/ui/brand'
import { Kbd } from '@/components/ui/feedback'
import { useActions } from '@/features/actions/context'
import { api } from '@/lib/api/endpoints'
import { formatPhone } from '@/lib/format'
import { useIsOwner } from '@/queries/auth'
import { NAV_ITEMS } from './nav'

const itemClass =
  'flex cursor-pointer select-none items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground outline-none data-[selected=true]:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground'
const groupClass =
  '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[0.6875rem] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-subtle'

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 glass-overlay data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content className="fixed left-1/2 top-[10dvh] z-50 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-3xl border border-white/70 glass-pop shadow-pop outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-top-2">
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Search customers or jump to a page</DialogPrimitive.Description>
          {open && <Palette close={() => onOpenChange(false)} />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function Palette({ close }: { close: () => void }) {
  const [search, setSearch] = useState('')
  const deferred = useDeferredValue(search.trim())
  const navigate = useNavigate()
  const actions = useActions()
  const isOwner = useIsOwner()
  const customers = useQuery({
    queryKey: ['palette', deferred],
    queryFn: () => api.customers.list({ search: deferred }),
    enabled: deferred.length >= 2,
    staleTime: 15_000,
  })

  const run = (fn: () => void) => {
    close()
    fn()
  }

  return (
    <Command
      label="Command menu"
      loop
      filter={(value, term, keywords) => {
        if (value.startsWith('customer:')) return 1 // already filtered by the server
        const hay = `${value} ${(keywords ?? []).join(' ')}`.toLowerCase()
        return term
          .toLowerCase()
          .split(/\s+/)
          .every((t) => hay.includes(t))
          ? 1
          : 0
      }}
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-5 shrink-0 text-subtle" />
        <Command.Input
          value={search}
          onValueChange={setSearch}
          placeholder="Search name, phone or vehicle number…"
          className="h-14 w-full bg-transparent text-base outline-none placeholder:text-subtle"
        />
        {customers.isFetching && <LoaderCircle className="size-4 shrink-0 animate-spin text-subtle" />}
      </div>
      <Command.List className="max-h-[min(60dvh,26.25rem)] overflow-y-auto overscroll-contain p-2 scrollbar-thin">
        <Command.Empty className="px-4 py-10 text-center text-sm text-muted-foreground">
          {deferred.length >= 2 && customers.isFetching ? 'Searching…' : 'No results.'}
        </Command.Empty>

        {deferred.length >= 2 && (customers.data?.results.length ?? 0) > 0 && (
          <Command.Group heading="Customers" className={groupClass}>
            {customers.data?.results.slice(0, 6).map((c) => (
              <Command.Item
                key={c.id}
                value={`customer:${c.id}`}
                onSelect={() => run(() => navigate(`/customers/${c.id}`))}
                className={itemClass}
              >
                <Avatar name={c.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{formatPhone(c.phone)}</span>
                </span>
                <span className="hidden gap-1 sm:flex">
                  {c.vehicles.slice(0, 2).map((v) => (
                    <Plate key={v.id} value={v.registration_number} size="xs" />
                  ))}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        <Command.Group heading="Go to" className={groupClass}>
          {NAV_ITEMS.filter((n) => !n.ownerOnly || isOwner).map((n) => (
            <PaletteItem key={n.to} value={`go ${n.label}`} icon={<n.icon />} onSelect={() => run(() => navigate(n.to))}>
              {n.label}
            </PaletteItem>
          ))}
        </Command.Group>

        <Command.Group heading="Actions" className={groupClass}>
          <PaletteItem
            value="add new customer vehicle"
            icon={<UserRoundPlus />}
            onSelect={() => run(() => navigate('/customers/new'))}
          >
            Add customer & vehicle
          </PaletteItem>
          <PaletteItem value="new job card" icon={<Wrench />} onSelect={() => run(() => actions.newJobCard())}>
            New job card
          </PaletteItem>
        </Command.Group>
      </Command.List>
      <div className="flex items-center gap-4 border-t border-border bg-white/35 px-4 py-2.5 text-[0.6875rem] text-subtle">
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> move
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>
            <CornerDownLeft className="size-3" />
          </Kbd>{' '}
          open
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <Kbd>Esc</Kbd> close
        </span>
      </div>
    </Command>
  )
}

function PaletteItem({
  value,
  icon,
  onSelect,
  children,
}: {
  value: string
  icon: ReactNode
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <Command.Item value={value} onSelect={onSelect} className={itemClass}>
      {icon}
      {children}
    </Command.Item>
  )
}
