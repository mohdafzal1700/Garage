import { Ban, ChevronRight, Search, UserRoundPlus, UsersRound, X } from 'lucide-react'
import { useDeferredValue } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/layout/app-shell'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Plate } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import type { CustomerFilter, CustomerListItem } from '@/lib/api/types'
import { diffDays, todayISO } from '@/lib/dates'
import { formatDue, formatPhone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCustomers } from '@/queries/operations'

const FILTERS: { value: CustomerFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'due_soon', label: 'Due in 30 days' },
  { value: 'dnc', label: 'Do not contact' },
]

export default function CustomersPage() {
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const filter = (params.get('filter') as CustomerFilter | null) ?? 'all'
  const deferred = useDeferredValue(search.trim())
  const query = useCustomers(deferred, filter)

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const rows = query.data?.pages.flatMap((p) => p.results) ?? []
  const count = query.data?.pages[0]?.count ?? 0

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Search by name, phone or vehicle number. Each vehicle keeps its own service schedule."
        actions={
          <Button asChild>
            <Link to="/customers/new">
              <UserRoundPlus /> Add customer
            </Link>
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input
            value={search}
            onChange={(e) => update('q', e.target.value)}
            placeholder="Name, 98470… or KL 07…"
            className="pl-10 pr-10"
            aria-label="Search customers"
          />
          {search && (
            <button
              type="button"
              onClick={() => update('q', '')}
              className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-subtle hover:bg-muted"
              aria-label="Clear search"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="-mx-4 overflow-x-auto px-4 scrollbar-none md:mx-0 md:px-0">
          <Segmented value={filter} onChange={(v) => update('filter', v)} options={FILTERS} label="Filter customers" />
        </div>
      </div>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[4.5rem] rounded-2xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<UsersRound />}
          title={deferred ? `No match for “${deferred}”` : 'No customers here'}
          description={deferred ? 'Try the last 4 digits of the phone or the vehicle number.' : 'Add your first customer or import your old records from Settings.'}
          action={
            <Button asChild variant="secondary">
              <Link to="/customers/new">
                <UserRoundPlus /> Add customer
              </Link>
            </Button>
          }
        />
      ) : (
        <div className={cn('transition-opacity', query.isPlaceholderData && 'opacity-60')}>
          <div className="glass-card overflow-hidden rounded-2xl border">
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,2fr)_minmax(0,1.3fr)_1.5rem] gap-4 border-b border-border bg-surface-2 px-5 py-2.5 text-xs font-medium text-subtle md:grid">
              <span>Customer</span>
              <span>Vehicles</span>
              <span>Next service</span>
              <span />
            </div>
            <ul className="divide-y divide-border">
              {rows.map((c) => (
                <CustomerRow key={c.id} customer={c} />
              ))}
            </ul>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Showing {rows.length} of {count}
            </span>
            {query.hasNextPage && (
              <Button variant="secondary" size="sm" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
                Load more
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CustomerRow({ customer: c }: { customer: CustomerListItem }) {
  const today = todayISO()
  const days = c.next_due_date ? diffDays(c.next_due_date, today) : null
  const tone = c.do_not_contact ? 'neutral' : days === null ? 'neutral' : days < 0 ? 'rose' : days <= 7 ? 'amber' : 'blue'
  return (
    <li>
      <Link
        to={`/customers/${c.id}`}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors hover:bg-surface-2 md:grid-cols-[minmax(0,2.2fr)_minmax(0,2fr)_minmax(0,1.3fr)_1.5rem] md:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={c.name} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate font-medium">
              {c.name}
              {c.do_not_contact && <Ban className="size-3.5 shrink-0 text-rose-500" aria-label="Do not contact" />}
            </p>
            <p className="truncate text-[0.8125rem] tabular-nums text-muted-foreground">{formatPhone(c.phone)}</p>
          </div>
        </div>
        <div className="col-span-2 row-start-2 flex flex-wrap gap-1.5 md:col-span-1 md:row-start-auto">
          {c.vehicles.map((v) => (
            <Plate key={v.id} value={v.registration_number} />
          ))}
        </div>
        <div className="col-start-2 row-start-1 md:col-start-auto md:row-start-auto">
          {c.do_not_contact ? (
            <Badge tone="neutral">Do not contact</Badge>
          ) : c.next_due_date ? (
            <Badge tone={tone} dot>
              {formatDue(c.next_due_date, today)}
            </Badge>
          ) : (
            <span className="text-xs text-subtle">No reminder</span>
          )}
        </div>
        <ChevronRight className="hidden size-4 text-subtle md:block" />
      </Link>
    </li>
  )
}
