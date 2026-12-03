import { Activity, CalendarClock, CheckCircle2, Zap } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Card } from '@/components/ui/card'
import { ProgressRing } from '@/components/ui/feedback'
import { ContactButtons } from '@/features/actions/contact-buttons'
import type { TodayItem, TodayResponse } from '@/lib/api/types'
import { addDaysISO, parseISODate } from '@/lib/dates'
import { formatDue, formatTime } from '@/lib/format'
import { RESULT_META } from '@/lib/status'
import { TONE_ICON } from '@/lib/tones'
import { cn, percent } from '@/lib/utils'
import { todayISO } from '@/lib/dates'
import { toTarget } from './today-card'

function RailHeader({ icon: Icon, title, hint }: { icon: typeof Activity; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" />
      </span>
      <h3 className="text-[0.9375rem] font-semibold tracking-tight">{title}</h3>
      {hint && <span className="ml-auto text-xs font-medium text-muted-foreground">{hint}</span>}
    </div>
  )
}

/* ------------------------------------------------------------- progress */

export function ProgressCard({ data }: { data: TodayResponse }) {
  const remaining = data.overdue.length + data.callbacks.length + data.upcoming.length
  const total = data.done_today + remaining
  const value = total ? data.done_today / total : 1
  const logged = data.recent
  const booked = logged.filter((f) => f.result === 'booked').length
  const bookRate = percent(booked, logged.length)
  const message =
    remaining === 0
      ? 'All caught up for today.'
      : value >= 0.75
        ? 'Almost there, keep going.'
        : value >= 0.4
          ? 'Good pace. Callbacks first.'
          : 'Start with overdue and callbacks.'

  return (
    <Card className="relative overflow-hidden p-6">
      <div aria-hidden className="pointer-events-none absolute -right-12 -top-14 size-44 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative flex items-center gap-5">
        <ProgressRing value={value} size={96} stroke={9}>
          <span className="text-xl font-semibold tabular-nums">{percent(data.done_today, total)}%</span>
        </ProgressRing>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Today's progress</p>
          <p className="mt-1 text-3xl font-semibold leading-none tracking-tight tabular-nums">
            {data.done_today}
            <span className="text-lg font-medium text-subtle"> of {total}</span>
          </p>
          <p className="mt-2 text-xs leading-snug text-muted-foreground">{message}</p>
        </div>
      </div>

      <div className="relative mt-6 grid grid-cols-2 gap-3">
        <MiniStat label="Booked today" value={String(booked)} hint={logged.length ? `${bookRate}% of calls` : 'No calls yet'} />
        <MiniStat label="Still to call" value={String(data.overdue.length + data.callbacks.length)} hint="overdue + callbacks" />
      </div>
    </Card>
  )
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl bg-surface-2/80 px-3.5 py-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold leading-none tabular-nums">{value}</p>
      <p className="mt-1.5 text-[0.6875rem] text-subtle">{hint}</p>
    </div>
  )
}

/* -------------------------------------------------------------- up next */

/** The three people to call first: overdue, then callbacks. One tap to call. */
export function UpNextCard({ data }: { data: TodayResponse }) {
  const queue: TodayItem[] = [...data.overdue, ...data.callbacks].slice(0, 3)
  if (queue.length === 0) return null
  return (
    <Card className="p-6">
      <RailHeader icon={Zap} title="Up next" hint="call these first" />
      <ul className="mt-5 space-y-4">
        {queue.map((item) => (
          <li key={item.cycle_id} className="flex items-center gap-3">
            <Avatar name={item.customer.name} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-tight">{item.customer.name}</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {item.missed_booking ? 'Missed booking' : formatDue(item.due_date, todayISO())}
              </p>
            </div>
            <ContactButtons
              compact
              target={{ customer: item.customer, vehicle: item.vehicle, dueDate: item.due_date, followUp: toTarget(item) }}
            />
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ----------------------------------------------------------- coming due */

/** A week strip: one tile per day with its date and how many vehicles fall due. */
export function NextDaysCard({ data }: { data: TodayResponse }) {
  const days = Array.from({ length: data.window_days + 1 }, (_, i) => addDaysISO(data.date, i))
  const counts = days.map((d) => data.upcoming.filter((item) => item.due_date === d).length)
  const sum = counts.reduce((a, b) => a + b, 0)
  const next = [...data.upcoming].sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 3)

  return (
    <Card className="p-6">
      <RailHeader icon={CalendarClock} title="Coming due" hint={`${sum} in ${data.window_days} days`} />
      <div className="mt-5 grid grid-cols-4 gap-2" role="list" aria-label="Vehicles due per day">
        {days.map((d, i) => {
          const n = counts[i] ?? 0
          const date = parseISODate(d)
          const today = i === 0
          return (
            <div
              key={d}
              role="listitem"
              aria-label={`${date.toDateString()}: ${n} due`}
              className={cn(
                'flex flex-col items-center rounded-xl px-1 py-2.5',
                today ? 'bg-primary text-primary-foreground shadow-card' : n ? 'bg-surface-2/80' : 'bg-transparent ring-1 ring-inset ring-border/70',
              )}
            >
              <span className={cn('text-[0.6875rem] font-medium uppercase', today ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                {today ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'short' })}
              </span>
              <span className="mt-0.5 text-lg font-semibold leading-tight tabular-nums">{date.getDate()}</span>
              <span className={cn('mt-0.5 text-[0.6875rem] tabular-nums', today ? 'text-primary-foreground/80' : n ? 'font-semibold text-primary' : 'text-subtle')}>
                {n ? `${n} due` : '–'}
              </span>
            </div>
          )
        })}
      </div>

      {next.length > 0 && (
        <ul className="mt-5 space-y-3 border-t border-border/60 pt-4">
          {next.map((item) => (
            <li key={item.cycle_id} className="flex items-center gap-3 text-sm">
              <span className="w-12 shrink-0 text-xs font-medium text-muted-foreground">
                {parseISODate(item.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{item.customer.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{item.vehicle.registration_number.slice(-4)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/* ---------------------------------------------------------- logged today */

export function RecentActivityCard({ data }: { data: TodayResponse }) {
  return (
    <Card className="p-6">
      <RailHeader icon={CheckCircle2} title="Logged today" hint={`${data.done_today} saved`} />
      {data.recent.length === 0 ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Activity className="size-4" /> Nothing logged yet today.
        </p>
      ) : (
        <ol className="relative mt-5 space-y-5">
          {/* the timeline rail */}
          <span aria-hidden className="absolute bottom-3 left-[1.0625rem] top-3 w-px bg-border" />
          {data.recent.map((f) => {
            const meta = RESULT_META[f.result]
            return (
              <li key={f.id} className="relative flex items-start gap-3">
                <span className={cn('relative z-10 grid size-9 shrink-0 place-items-center rounded-full ring-4 ring-white/70', TONE_ICON[meta.tone])}>
                  <meta.icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="truncate text-sm font-semibold leading-tight">{f.customer.name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{meta.label}</span> · {f.user_name.split(' ')[0]}
                  </p>
                </div>
                <span className="shrink-0 pt-0.5 text-xs tabular-nums text-subtle">{formatTime(f.contacted_at)}</span>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}
