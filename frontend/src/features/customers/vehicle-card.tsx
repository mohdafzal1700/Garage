import { CalendarClock, CalendarPlus, Ellipsis, PhoneForwarded, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Badge, type Tone } from '@/components/ui/badge'
import { Plate } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { ProgressRing } from '@/components/ui/feedback'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/menu'
import { useActions, type FollowUpTarget } from '@/features/actions/context'
import type { CustomerRef, Vehicle } from '@/lib/api/types'
import { diffDays, todayISO } from '@/lib/dates'
import { formatDate, formatDay, formatDue, formatKm } from '@/lib/format'
import { RESULT_META } from '@/lib/status'
import { vehicleLabel } from '@/lib/vehicle'
import { ScheduleDialog } from './vehicle-dialogs'

function cycleSummary(v: Vehicle): { label: string; tone: Tone; detail?: string } {
  const c = v.current_cycle
  const today = todayISO()
  if (!c || c.status === 'closed') {
    return { label: 'No active reminder', tone: 'neutral', detail: c?.closed_reason || undefined }
  }
  if (c.status === 'in_service') return { label: `In workshop${c.job_card ? ` · ${c.job_card.number}` : ''}`, tone: 'amber' }
  if (c.status === 'booked' && c.booked_date) {
    return c.booked_date < today
      ? { label: 'Missed booking', tone: 'rose', detail: `Was booked for ${formatDay(c.booked_date)}` }
      : { label: `Booked for ${formatDay(c.booked_date)}`, tone: 'violet' }
  }
  const last = c.last_followup
  if (last && (last.result === 'call_later' || last.result === 'no_answer') && c.next_action_date) {
    return { label: `Callback ${formatDay(c.next_action_date)}`, tone: 'amber', detail: `${RESULT_META[last.result].label} · ${c.attempts} attempt${c.attempts === 1 ? '' : 's'}` }
  }
  return { label: formatDue(c.due_date, today), tone: c.due_date < today ? 'rose' : diffDays(c.due_date, today) <= 14 ? 'amber' : 'blue' }
}

export function VehicleCard({ vehicle: v, customer }: { vehicle: Vehicle; customer: CustomerRef }) {
  const actions = useActions()
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const today = todayISO()
  const s = v.schedule
  const c = v.current_cycle
  const summary = cycleSummary(v)
  const due = c && c.status !== 'closed' ? c.due_date : s.next_due_date

  // Ring: share of the service interval that has passed since the last service.
  let progress = 0
  if (s.last_service_date && due) {
    const span = Math.max(1, diffDays(due, s.last_service_date))
    progress = diffDays(today, s.last_service_date) / span
  }
  const overdue = !!due && due < today
  const ringColor = overdue ? 'stroke-rose-500' : progress > 0.85 ? 'stroke-amber-500' : 'stroke-primary'
  const daysLeft = due ? diffDays(due, today) : null

  const canFollowUp = !!c && (c.status === 'open' || c.status === 'booked') && !customer.do_not_contact
  const target: FollowUpTarget | null =
    c && canFollowUp
      ? {
          cycle_id: c.id,
          customer,
          vehicle: v,
          due_date: c.due_date,
          status: c.status,
          booked_date: c.booked_date,
          missed_booking: c.status === 'booked' && !!c.booked_date && c.booked_date < today,
          schedule: s,
        }
      : null

  return (
    <article className="flex flex-col glass-card rounded-2xl border p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Plate value={v.registration_number} size="md" />
          <p className="mt-2 truncate font-semibold tracking-tight">{vehicleLabel(v)}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Vehicle options">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setScheduleOpen(true)}>
              <CalendarClock /> Edit service schedule
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.newJobCard({ ...v, customer, interval_months: s.interval_months, open_cycle: c && c.status !== 'closed' ? { id: c.id, status: c.status, due_date: c.due_date, booked_date: c.booked_date } : null })}>
              <Wrench /> New job card
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <ProgressRing value={Math.min(1, progress)} size={64} stroke={6} barClassName={ringColor} trackClassName="stroke-muted">
          <span className="text-center leading-none">
            <span className="block text-sm font-semibold tabular-nums">{daysLeft === null ? '—' : Math.abs(daysLeft)}</span>
            <span className="text-[0.5625rem] uppercase tracking-wide text-subtle">{daysLeft !== null && daysLeft < 0 ? 'late' : 'days'}</span>
          </span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <Badge tone={summary.tone}>{summary.label}</Badge>
          {summary.detail && <p className="mt-1 truncate text-xs text-muted-foreground">{summary.detail}</p>}
          <p className="mt-1.5 text-xs text-muted-foreground">Next service {formatDate(due)}</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-surface-2 p-3 text-xs">
        <div>
          <dt className="text-subtle">Last service</dt>
          <dd className="mt-0.5 font-medium">{formatDate(s.last_service_date, 'd MMM yy')}</dd>
        </div>
        <div>
          <dt className="text-subtle">Interval</dt>
          <dd className="mt-0.5 font-medium">{s.interval_months} months</dd>
        </div>
        <div>
          <dt className="text-subtle">Odometer</dt>
          <dd className="mt-0.5 font-medium tabular-nums">{formatKm(s.last_km)}</dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        {target ? (
          <Button size="sm" variant="secondary" onClick={() => actions.openFollowUp(target)}>
            <PhoneForwarded /> Log follow-up
          </Button>
        ) : (!c || c.status === 'closed') && (
          <Button size="sm" variant="secondary" onClick={() => setScheduleOpen(true)}>
            <CalendarPlus /> Start reminder
          </Button>
        )}
        {c?.status === 'in_service' && c.job_card && (
          <Button size="sm" variant="secondary" onClick={() => actions.openJobCard(c.job_card!.id)}>
            <Wrench /> Open {c.job_card.number}
          </Button>
        )}
      </div>

      <ScheduleDialog vehicle={v} open={scheduleOpen} onOpenChange={setScheduleOpen} />
    </article>
  )
}
