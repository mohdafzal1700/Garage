import { CalendarCheck, PhoneCall, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { ContactButtons } from '@/features/actions/contact-buttons'
import { useActions } from '@/features/actions/context'
import { rupees } from '@/features/whatsapp/wa-meta'
import type { VoiceCall } from '@/lib/api/types'
import { formatPhone, formatWhen } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatReg, vehicleLabel } from '@/lib/vehicle'
import { useVoiceCalls } from '@/queries/voice'
import { VOICE_OUTCOME_META, VoiceStatusBadge, formatSeconds } from './voice-meta'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'booking', label: 'Pressed 1' },
  { value: 'answered', label: 'Answered' },
  { value: 'unanswered', label: 'Unanswered' },
  { value: 'opted_out', label: 'Pressed 9' },
  { value: 'scheduled', label: 'Scheduled' },
]

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function Row({ c }: { c: VoiceCall }) {
  const actions = useActions()
  const outcome = VOICE_OUTCOME_META[c.outcome]
  const canLog = c.key === '1' && c.customer && c.vehicle && c.cycle?.status === 'open'

  return (
    <li className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_6rem] sm:items-center">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{c.customer?.name ?? formatPhone(c.phone)}</p>
        <p className="truncate text-xs text-muted-foreground">
          {c.vehicle ? `${vehicleLabel(c.vehicle)} · ${formatReg(c.vehicle.registration_number)}` : formatPhone(c.phone)}
        </p>
      </div>
      <div className="min-w-0">
        <p className="truncate text-[0.8125rem]">{c.script_name}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          {c.attempt > 1 && <Badge tone="amber">Second try</Badge>}
          {outcome && <Badge tone={outcome.tone}>{outcome.label}</Badge>}
          {c.fallback !== 'none' && <Badge tone="blue">WhatsApp {c.fallback === 'sent' ? 'sent' : 'on its way'}</Badge>}
        </div>
      </div>
      <div className="flex flex-col items-start gap-1.5 sm:items-end">
        <VoiceStatusBadge status={c.status} />
        <div className="flex items-center gap-2">
          {canLog && (
            <Button
              size="xs"
              onClick={() =>
                actions.openFollowUp({
                  cycle_id: c.cycle!.id,
                  customer: c.customer!,
                  vehicle: c.vehicle!,
                  due_date: c.cycle!.due_date,
                  status: c.cycle!.status,
                  booked_date: c.cycle!.booked_date,
                })
              }
            >
              <CalendarCheck /> Log booking
            </Button>
          )}
          {c.customer && <ContactButtons compact target={{ customer: c.customer, vehicle: c.vehicle }} />}
        </div>
      </div>
      <div className="text-xs text-muted-foreground sm:text-right">
        <p className="tabular-nums">{c.duration_s ? formatSeconds(c.duration_s) : '—'} · {rupees(c.cost)}</p>
        <p>{formatWhen(c.started_at)}</p>
      </div>
    </li>
  )
}

export function CallLogTab() {
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search)
  const query = useVoiceCalls(status, debounced)
  const items = query.data?.pages.flatMap((p) => p.results) ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full overflow-x-auto scrollbar-none">
          <Segmented size="sm" value={status} onChange={setStatus} options={FILTERS} />
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or script" className="h-10 pl-10" aria-label="Search calls" />
        </div>
      </div>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : items.length === 0 ? (
        <EmptyState icon={<PhoneCall />} title="No calls here" description="Calls you start, and what customers pressed, will be listed here." />
      ) : (
        <Card className={cn('overflow-hidden', query.isPlaceholderData && 'opacity-70 transition-opacity')}>
          <ul className="divide-y divide-border">
            {items.map((c) => (
              <Row key={c.id} c={c} />
            ))}
          </ul>
          {query.hasNextPage && (
            <div className="border-t border-border p-3 text-center">
              <Button variant="ghost" size="sm" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
                Show more
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
