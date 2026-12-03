import { CarFront, Search, X } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Plate } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import type { VehicleSearchResult } from '@/lib/api/types'
import { todayISO } from '@/lib/dates'
import { formatDay, formatDue, formatPhone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { vehicleLabel } from '@/lib/vehicle'
import { useVehicleSearch } from '@/queries/operations'

function cycleHint(v: VehicleSearchResult) {
  const c = v.open_cycle
  if (!c) return null
  const today = todayISO()
  if (c.status === 'booked' && c.booked_date === today) return { tone: 'violet' as const, label: 'Booked for today' }
  if (c.status === 'booked' && c.booked_date) return { tone: 'violet' as const, label: `Booked ${formatDay(c.booked_date)}` }
  if (c.status === 'in_service') return { tone: 'amber' as const, label: 'In workshop' }
  return { tone: c.due_date < today ? ('rose' as const) : ('blue' as const), label: formatDue(c.due_date, today) }
}

export function VehiclePicker({
  value,
  onChange,
  error,
}: {
  value: VehicleSearchResult | null
  onChange: (v: VehicleSearchResult | null) => void
  error?: string
}) {
  const [search, setSearch] = useState('')
  const deferred = useDeferredValue(search.trim())
  const results = useVehicleSearch(deferred, !value)

  if (value) {
    const hint = cycleHint(value)
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary-soft/40 p-3">
        <div className="grid size-10 place-items-center rounded-xl bg-surface text-primary shadow-card">
          <CarFront className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Plate value={value.registration_number} />
            {hint && <Badge tone={hint.tone}>{hint.label}</Badge>}
          </div>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            {vehicleLabel(value)} · {value.customer.name}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => onChange(null)} aria-label="Change vehicle">
          <X />
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Vehicle number, phone or name"
          className="pl-10"
          aria-invalid={!!error}
          autoFocus
        />
      </div>
      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
      <div className={cn('overflow-hidden rounded-2xl border border-border', results.isFetching && 'opacity-70')}>
        {results.isPending ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : results.data?.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">No vehicle matches “{deferred}”.</p>
        ) : (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto">
            {!deferred && (
              <li className="bg-surface-2 px-4 py-2 text-xs font-medium text-subtle">Suggested: booked vehicles first</li>
            )}
            {results.data?.map((v) => {
              const hint = cycleHint(v)
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => onChange(v)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2"
                  >
                    <Plate value={v.registration_number} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{v.customer.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {vehicleLabel(v)} · {formatPhone(v.customer.phone)}
                      </p>
                    </div>
                    {hint && <Badge tone={hint.tone}>{hint.label}</Badge>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
