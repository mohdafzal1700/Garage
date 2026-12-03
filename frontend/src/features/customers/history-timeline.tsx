import { ClipboardList, ClockFading } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { TONE_ICON } from '@/lib/tones'
import { Plate } from '@/components/ui/brand'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { useActions } from '@/features/actions/context'
import type { CustomerHistory, FollowUp, JobCard, VehicleRef } from '@/lib/api/types'
import { formatDay, formatINR, formatWhen } from '@/lib/format'
import { JOB_STATUS_META, RESULT_META, SERVICE_TYPE_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { useCustomerHistory } from '@/queries/operations'

type Entry =
  | { kind: 'followup'; at: string; data: FollowUp & { vehicle: VehicleRef } }
  | { kind: 'job'; at: string; data: JobCard }

function entries(history: CustomerHistory): Entry[] {
  return [
    ...history.followups.map((f) => ({ kind: 'followup' as const, at: f.contacted_at, data: f })),
    ...history.job_cards.map((j) => ({ kind: 'job' as const, at: j.completed_at ?? j.created_at, data: j })),
  ].sort((a, b) => b.at.localeCompare(a.at))
}

export function HistoryTimeline({ customerId, multipleVehicles }: { customerId: number; multipleVehicles: boolean }) {
  const history = useCustomerHistory(customerId)
  const actions = useActions()
  const [filter, setFilter] = useState<'all' | 'followup' | 'job'>('all')
  const [limit, setLimit] = useState(12)

  if (history.isError) return <ErrorState error={history.error} onRetry={() => history.refetch()} />
  if (history.isPending) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-2xl" />
        ))}
      </div>
    )
  }

  const all = entries(history.data)
  const list = all.filter((e) => filter === 'all' || e.kind === filter)

  return (
    <div>
      <Segmented
        value={filter}
        onChange={setFilter}
        size="sm"
        className="mb-5"
        options={[
          { value: 'all', label: 'All', count: all.length },
          { value: 'followup', label: 'Follow-ups', count: history.data.followups.length },
          { value: 'job', label: 'Job cards', count: history.data.job_cards.length },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState compact icon={<ClockFading />} title="Nothing here yet" description="Follow-ups and job cards will appear here." />
      ) : (
        <ol className="relative space-y-5 border-l border-border pl-6">
          {list.slice(0, limit).map((e) =>
            e.kind === 'followup' ? (
              <FollowUpEntry key={`f${e.data.id}`} f={e.data} showVehicle={multipleVehicles} />
            ) : (
              <li key={`j${e.data.id}`} className="relative">
                <span className={cn('absolute -left-[2.1875rem] top-0.5 grid size-[1.375rem] place-items-center rounded-full ring-4 ring-white/80', TONE_ICON[JOB_STATUS_META[e.data.status].tone])}>
                  <ClipboardList className="size-3" />
                </span>
                <button
                  type="button"
                  onClick={() => actions.openJobCard(e.data.id)}
                  className="w-full glass-card rounded-2xl border p-3.5 text-left transition-shadow hover:shadow-pop"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{e.data.number}</span>
                    <Badge tone={JOB_STATUS_META[e.data.status].tone}>{JOB_STATUS_META[e.data.status].label}</Badge>
                    <span className="text-xs text-muted-foreground">{SERVICE_TYPE_META[e.data.service_type].label}</span>
                    {e.data.amount && e.data.status === 'completed' && (
                      <span className="ml-auto text-sm font-semibold tabular-nums">{formatINR(e.data.amount)}</span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{e.data.work_done || e.data.complaint}</p>
                  <p className="mt-1.5 flex items-center gap-2 text-xs text-subtle">
                    {multipleVehicles && <Plate value={e.data.vehicle.registration_number} size="xs" />}
                    {formatDay(e.data.date)} · {e.data.created_by_name}
                  </p>
                </button>
              </li>
            ),
          )}
        </ol>
      )}
      {list.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + 12)} className="mt-5 text-sm font-medium text-primary hover:underline">
          Show older ({list.length - limit} more)
        </button>
      )}
    </div>
  )
}

function FollowUpEntry({ f, showVehicle }: { f: FollowUp & { vehicle: VehicleRef }; showVehicle: boolean }) {
  const meta = RESULT_META[f.result]
  return (
    <li className="relative">
      <span className={cn('absolute -left-[2.1875rem] top-0.5 grid size-[1.375rem] place-items-center rounded-full ring-4 ring-white/80', TONE_ICON[meta.tone])}>
        <meta.icon className="size-3" />
      </span>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-medium">{meta.label}</span>
        {f.booked_date && <span className="text-xs text-muted-foreground">visit {formatDay(f.booked_date)}</span>}
        {f.next_date && f.result !== 'not_due_yet' && <span className="text-xs text-muted-foreground">· next {formatDay(f.next_date)}</span>}
        {f.result === 'not_due_yet' && f.next_date && <span className="text-xs text-muted-foreground">· due moved to {formatDay(f.next_date)}</span>}
        {showVehicle && <Plate value={f.vehicle.registration_number} size="xs" />}
      </div>
      {(f.closed_reason || f.note) && <p className="mt-0.5 text-sm text-muted-foreground">{[f.closed_reason, f.note].filter(Boolean).join(' · ')}</p>}
      <p className="mt-0.5 text-xs text-subtle">
        {formatWhen(f.contacted_at)} · {f.user_name} · {f.channel === 'whatsapp' ? 'WhatsApp' : f.channel === 'in_person' ? 'In person' : 'Call'}
      </p>
    </li>
  )
}
