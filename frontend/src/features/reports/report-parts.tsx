import { ArrowDownRight, ArrowUpRight, CalendarClock, Check, ChevronRight, Crown, Gauge, Minus, Pencil, Target } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { Avatar } from '@/components/ui/avatar'
import { Card } from '@/components/ui/card'
import { ProgressRing } from '@/components/ui/feedback'
import { ContactButtons } from '@/features/actions/contact-buttons'
import type { DailyPoint, FollowUpResult, MonthlyReport } from '@/lib/api/types'
import { parseISODate } from '@/lib/dates'
import { formatDay, formatINR, formatINRCompact, formatNumber } from '@/lib/format'
import { RESULT_META, RESULT_ORDER } from '@/lib/status'
import { cn, percent, toNumber } from '@/lib/utils'

/* ------------------------------------------------------------ shared bits */

export function Panel({
  title,
  description,
  action,
  className,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={cn('flex flex-col rounded-xl p-5 sm:p-6', className)}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold tracking-tight">{title}</h3>
          {description && <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

export function pctChange(now: number, before: number): number | null {
  if (before === 0) return now === 0 ? 0 : null
  return Math.round(((now - before) / before) * 100)
}

/** Arrow + percentage; green up, red down, grey flat. */
export function Delta({ change }: { change: number | null }) {
  const up = change !== null && change > 0
  const down = change !== null && change < 0
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums',
        up && 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
        down && 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
        !up && !down && 'bg-muted text-muted-foreground',
      )}
    >
      <Icon className="size-3.5" />
      {change === null ? 'new' : `${Math.abs(change)}%`}
    </span>
  )
}

/* --------------------------------------------------------------- KPI tile */

export function KpiTile({
  label,
  value,
  current,
  previous,
  previousLabel,
  sub,
  icon,
  accent,
}: {
  label: string
  value: ReactNode
  current: number
  previous: number
  previousLabel: string
  sub?: ReactNode
  icon: ReactNode
  accent: string
}) {
  const max = Math.max(1, current, previous)
  return (
    <Card className="rounded-xl p-5">
      <div className="flex items-center justify-between">
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{label}</p>
        <span className={cn('grid size-8 place-items-center rounded-lg [&_svg]:size-4', accent)}>{icon}</span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <p className="text-3xl font-semibold leading-none tracking-tight tabular-nums">{value}</p>
        <Delta change={pctChange(current, previous)} />
      </div>

      {/* this month against last month, drawn to the same scale */}
      <div className="mt-4 space-y-1.5" aria-hidden>
        <div className="h-1.5 rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${(current / max) * 100}%` }} />
        </div>
        <div className="h-1.5 rounded-full bg-muted">
          <div className="h-full rounded-full bg-subtle/60 transition-[width] duration-700" style={{ width: `${(previous / max) * 100}%` }} />
        </div>
      </div>
      <p className="mt-2.5 text-xs text-muted-foreground">
        {previousLabel}
        {sub && <span className="block text-subtle">{sub}</span>}
      </p>
    </Card>
  )
}

/* ----------------------------------------------------------------- funnel */

export function FunnelPanel({ report }: { report: MonthlyReport }) {
  const t = report.totals
  const steps = [
    { label: 'Followed up', value: t.followed_up, color: 'bg-funnel-1' },
    { label: 'Booked', value: t.booked, color: 'bg-funnel-2' },
    { label: 'Came in', value: t.came_in, color: 'bg-funnel-3' },
  ]
  const max = Math.max(1, t.followed_up)
  return (
    <Panel title="Follow-up funnel" description="Same service cycles, tracked to the visit even if it happened later.">
      <div className="space-y-1">
        {steps.map((s, i) => {
          const prev = steps[i - 1]
          const step = prev ? percent(s.value, prev.value) : null
          return (
            <div key={s.label}>
              {step !== null && (
                <div className="flex items-center gap-2 py-1.5 pl-1 text-xs text-muted-foreground">
                  <ChevronRight className="size-3.5 rotate-90 text-subtle" />
                  <b className="font-semibold tabular-nums text-foreground">{step}%</b> of {prev!.label.toLowerCase()} moved on
                </div>
              )}
              <div className="rounded-lg bg-surface-2/70 p-3.5">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium">{s.label}</span>
                  <b className="text-xl font-semibold tabular-nums">{formatNumber(s.value)}</b>
                </div>
                <div
                  className="h-2 rounded-full bg-muted"
                  role="meter"
                  aria-valuenow={s.value}
                  aria-valuemin={0}
                  aria-valuemax={max}
                  aria-label={s.label}
                >
                  <div className={cn('h-full rounded-full transition-[width] duration-700', s.color)} style={{ width: `${(s.value / max) * 100}%` }} />
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">A visit counts when a job card linked to the follow-up is opened.</p>
    </Panel>
  )
}

/* ------------------------------------------------------------ daily chart */

function DailyTooltip({ active, payload }: Pick<TooltipContentProps<ValueType, NameType>, 'active' | 'payload'>) {
  const point = payload?.[0]?.payload as DailyPoint | undefined
  if (!active || !point) return null
  return (
    <div className="min-w-44 rounded-xl border border-white/70 glass-pop px-3 py-2.5 shadow-pop">
      <p className="text-base font-semibold tabular-nums">
        {point.total} <span className="text-xs font-normal text-muted-foreground">follow-ups</span>
      </p>
      <p className="text-xs text-muted-foreground">{formatDay(point.date)}</p>
      {point.total > 0 && (
        <ul className="mt-2 space-y-1 border-t border-border pt-2 text-xs">
          {RESULT_ORDER.filter((r) => point[r] > 0).map((r) => (
            <li key={r} className="flex justify-between gap-4">
              <span className="text-muted-foreground">{RESULT_META[r].label}</span>
              <span className="font-medium tabular-nums">{point[r]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function DailyChart({ daily, asTable }: { daily: DailyPoint[]; asTable: boolean }) {
  if (daily.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">No days to show yet.</p>
  if (asTable) {
    return (
      <div className="max-h-72 overflow-y-auto rounded-xl border border-border scrollbar-thin">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-surface-2 text-xs text-muted-foreground backdrop-blur">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Day</th>
              <th className="px-3 py-2 text-right font-medium">Follow-ups</th>
              <th className="px-3 py-2 text-right font-medium">Booked</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {daily.map((d) => (
              <tr key={d.date}>
                <td className="px-3 py-1.5">{formatDay(d.date)}</td>
                <td className="px-3 py-1.5 text-right">{d.total}</td>
                <td className="px-3 py-1.5 text-right">{d.booked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  const data = daily.map((d) => ({ ...d, other: d.total - d.booked }))
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barCategoryGap={3}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="date"
            tickFormatter={(d: string) => String(parseISODate(d).getDate())}
            tickLine={false}
            axisLine={{ stroke: 'var(--chart-axis)' }}
            tick={{ fill: 'var(--muted-foreground)', fontSize: '0.6875rem' }}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: '0.6875rem' }} width={36} />
          <Tooltip content={DailyTooltip} cursor={{ fill: 'var(--muted)', opacity: 0.6 }} />
          <Bar dataKey="booked" stackId="a" name="Booked" fill="#10b981" maxBarSize={20} />
          <Bar dataKey="other" stackId="a" name="Other results" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ChartLegend() {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-emerald-500" /> Booked
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-chart-1" /> Other results
      </span>
    </div>
  )
}

/* ------------------------------------------------------------ results donut */

const RESULT_HEX: Record<FollowUpResult, string> = {
  booked: '#10b981',
  call_later: '#f59e0b',
  no_answer: '#f97316',
  not_due_yet: '#0ea5e9',
  went_elsewhere: '#94a3b8',
}

export function ResultsPanel({ report }: { report: MonthlyReport }) {
  const rows = RESULT_ORDER.map((r) => ({ result: r, count: report.results.find((x) => x.result === r)?.count ?? 0 }))
  const total = rows.reduce((s, r) => s + r.count, 0)
  return (
    <Panel title="Results logged" description={`${formatNumber(total)} follow-ups this month`}>
      {total === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nothing logged yet.</p>
      ) : (
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <div className="relative size-40 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={rows} dataKey="count" nameKey="result" innerRadius="68%" outerRadius="100%" paddingAngle={2} stroke="none">
                  {rows.map((r) => (
                    <Cell key={r.result} fill={RESULT_HEX[r.result]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="text-2xl font-semibold leading-none tabular-nums">{total}</p>
                <p className="mt-1 text-[0.6875rem] text-muted-foreground">logged</p>
              </div>
            </div>
          </div>
          <ul className="w-full min-w-0 flex-1 space-y-2.5">
            {rows.map((r) => {
              const meta = RESULT_META[r.result]
              return (
                <li key={r.result} className="flex items-center gap-2.5 text-sm">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: RESULT_HEX[r.result] }} />
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{meta.label}</span>
                  <b className="font-semibold tabular-nums">{r.count}</b>
                  <span className="w-9 text-right text-xs tabular-nums text-subtle">{percent(r.count, total)}%</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Panel>
  )
}

/* ------------------------------------------------------------ staff board */

export function StaffPanel({ report }: { report: MonthlyReport }) {
  const rows = [...report.staff].sort((a, b) => b.booked - a.booked || b.followups - a.followups)
  const max = Math.max(1, ...rows.map((s) => s.followups))
  return (
    <Panel title="Team leaderboard" description="Ranked by bookings this month">
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No follow-ups logged.</p>
      ) : (
        <ol className="space-y-4">
          {rows.map((s, i) => {
            const rate = percent(s.booked, s.followups)
            return (
              <li key={s.user_id} className="flex items-center gap-3">
                <span className="relative">
                  <Avatar name={s.name} size="md" />
                  {i === 0 && (
                    <span className="absolute -right-1 -top-1.5 grid size-5 place-items-center rounded-full bg-amber-400 text-amber-950 ring-2 ring-white">
                      <Crown className="size-3" />
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{s.name}</p>
                    <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      <b className="text-sm font-semibold text-foreground">{s.booked}</b> booked of {s.followups}
                    </p>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${(s.followups / max) * 100}%` }} />
                  </div>
                </div>
                <span
                  className={cn(
                    'w-12 shrink-0 rounded-md py-1 text-center text-xs font-semibold tabular-nums',
                    rate >= 50 ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
                  )}
                  title="Booking rate"
                >
                  {rate}%
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </Panel>
  )
}

/* ----------------------------------------------------------------- coverage */

export function CoveragePanel({ report }: { report: MonthlyReport }) {
  const share = report.due_in_month ? report.due_contacted / report.due_in_month : 0
  const left = Math.max(0, report.due_in_month - report.due_contacted)
  return (
    <Panel title="Coverage" description="Customers due this month who got at least one contact">
      <div className="flex items-baseline gap-2">
        <p className="text-4xl font-semibold leading-none tracking-tight tabular-nums">{Math.round(share * 100)}%</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {report.due_contacted} of {report.due_in_month}
        </p>
      </div>
      <div
        className="mt-4 h-2.5 rounded-full bg-muted"
        role="meter"
        aria-valuenow={Math.round(share * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Due customers contacted"
      >
        <div className="h-full rounded-full bg-chart-1 transition-[width] duration-700" style={{ width: `${share * 100}%` }} />
      </div>
      <div className="mt-5 flex items-center justify-between rounded-lg bg-surface-2/70 px-3.5 py-3 text-sm">
        <span className="text-muted-foreground">
          <b className="font-semibold tabular-nums text-foreground">{left}</b> still to contact
        </span>
        {left > 0 && (
          <Link to="/today" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
            Open Today <ChevronRight className="size-3.5" />
          </Link>
        )}
      </div>
    </Panel>
  )
}

/* ================================================================== extras */

/* ------------------------------------------------------- goal and pace */

const GOAL_KEY = 'garage.bookingGoal'

function readGoal(fallback: number) {
  try {
    const saved = Number(localStorage.getItem(GOAL_KEY))
    if (Number.isFinite(saved) && saved > 0) return Math.round(saved)
  } catch {
    /* storage unavailable */
  }
  return fallback
}

/** A monthly bookings target with a simple end-of-month forecast. The target is kept per browser. */
export function GoalPanel({
  booked,
  previousBooked,
  isCurrentMonth,
  dayOfMonth,
  daysInMonth,
}: {
  booked: number
  previousBooked: number
  isCurrentMonth: boolean
  dayOfMonth: number
  daysInMonth: number
}) {
  const [goal, setGoal] = useState(() => readGoal(Math.max(10, Math.round(previousBooked * 1.25))))
  const [editing, setEditing] = useState(false)
  const save = (n: number) => {
    const next = Math.max(1, Math.min(9999, Math.round(n) || goal))
    setGoal(next)
    try {
      localStorage.setItem(GOAL_KEY, String(next))
    } catch {
      /* storage unavailable */
    }
    setEditing(false)
  }
  const value = Math.min(1, booked / goal)
  const projected = isCurrentMonth ? Math.round((booked / Math.max(1, dayOfMonth)) * daysInMonth) : booked
  const daysLeft = isCurrentMonth ? daysInMonth - dayOfMonth : 0
  const needPerDay = daysLeft > 0 ? Math.max(0, goal - booked) / daysLeft : 0
  const hit = booked >= goal
  const onTrack = projected >= goal

  return (
    <Panel
      title="Booking goal"
      description={isCurrentMonth ? 'Where you will land at this pace' : 'How the month ended'}
      action={
        editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save(Number(new FormData(e.currentTarget).get('goal')))
            }}
            className="flex items-center gap-1.5"
          >
            <input
              name="goal"
              type="number"
              min={1}
              defaultValue={goal}
              autoFocus
              aria-label="Monthly booking goal"
              className="h-8 w-20 rounded-lg border border-border bg-surface px-2 text-sm tabular-nums outline-none focus:border-primary/50"
            />
            <button type="submit" className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground" aria-label="Save goal">
              <Check className="size-4" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Goal {goal} <Pencil className="size-3" />
          </button>
        )
      }
    >
      <div className="flex items-center gap-5">
        <ProgressRing value={value} size={104} stroke={10} barClassName={hit ? 'stroke-emerald-500' : 'stroke-primary'}>
          <span className="text-center leading-none">
            <span className="block text-2xl font-semibold tabular-nums">{booked}</span>
            <span className="mt-1 block text-[0.6875rem] text-muted-foreground">of {goal}</span>
          </span>
        </ProgressRing>
        <div className="min-w-0 space-y-2.5 text-sm">
          <p className="flex items-center gap-2">
            <Target className="size-4 text-muted-foreground" />
            {hit ? (
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">Goal reached</span>
            ) : (
              <span>
                <b className="font-semibold tabular-nums">{goal - booked}</b> more to go
              </span>
            )}
          </p>
          {isCurrentMonth ? (
            <>
              <p className="flex items-center gap-2 text-muted-foreground">
                <Gauge className="size-4" />
                Pace: <b className={cn('font-semibold tabular-nums', onTrack ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>{projected}</b> by month end
              </p>
              {!hit && daysLeft > 0 && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <CalendarClock className="size-4" />
                  Needs <b className="font-semibold tabular-nums text-foreground">{needPerDay.toFixed(1)}</b> a day for {daysLeft} days
                </p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">{hit ? 'Finished above target.' : `Finished ${goal - booked} short.`}</p>
          )}
        </div>
      </div>
    </Panel>
  )
}

/* --------------------------------------------------- best day to call */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function WeekdayPanel({ report }: { report: MonthlyReport }) {
  const rows = WEEKDAYS.map((name, d) => {
    const days = report.daily.filter((x) => parseISODate(x.date).getDay() === d)
    const total = days.reduce((s, x) => s + x.total, 0)
    const booked = days.reduce((s, x) => s + x.booked, 0)
    return { name, total, booked, rate: percent(booked, total) }
  })
  const max = Math.max(1, ...rows.map((r) => r.total))
  const eligible = rows.filter((r) => r.total >= 3)
  const best = [...eligible].sort((a, b) => b.rate - a.rate || b.total - a.total)[0]
  return (
    <Panel
      title="Best day to call"
      description={best ? `${best.name} converts best: ${best.rate}% of calls booked` : 'Not enough calls yet to compare days'}
    >
      <div className="flex h-36 items-end gap-2" role="list" aria-label="Follow-ups by weekday">
        {rows.map((r) => {
          const isBest = best?.name === r.name
          return (
            <div key={r.name} role="listitem" className="flex flex-1 flex-col items-center gap-1.5" title={`${r.name}: ${r.total} follow-ups, ${r.booked} booked`}>
              <span className={cn('text-[0.6875rem] font-semibold tabular-nums', r.total ? 'text-foreground' : 'text-subtle')}>{r.total ? `${r.rate}%` : '–'}</span>
              <div className="flex h-20 w-full items-end">
                <div
                  className={cn('w-full rounded-md transition-[height] duration-500', isBest ? 'bg-emerald-500' : 'bg-primary/30')}
                  style={{ height: r.total ? `${Math.max(8, (r.total / max) * 100)}%` : 3 }}
                />
              </div>
              <span className={cn('text-[0.6875rem]', isBest ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground')}>{r.name}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-xs text-subtle">Bar height is how many follow-ups; the number above is the share that booked.</p>
    </Panel>
  )
}

/* ------------------------------------------------------- revenue facts */

export function RevenuePanel({ report }: { report: MonthlyReport }) {
  const billed = report.records.filter((r) => r.billed_amount && toNumber(r.billed_amount) > 0)
  const total = toNumber(report.totals.billed_amount)
  const avg = billed.length ? total / billed.length : 0
  const perFollowUp = report.totals.followed_up ? total / report.totals.followed_up : 0
  const top = [...billed].sort((a, b) => toNumber(b.billed_amount) - toNumber(a.billed_amount)).slice(0, 3)
  const withBooking = report.records.filter((r) => r.booked_date)
  const avgAttempts = withBooking.length ? withBooking.reduce((s, r) => s + r.attempts, 0) / withBooking.length : 0
  return (
    <Panel title="Revenue facts" description="What follow-up brought in">
      <div className="grid grid-cols-3 gap-2">
        <Fact label="Avg bill" value={billed.length ? formatINRCompact(avg) : '–'} />
        <Fact label="Per follow-up" value={total ? formatINRCompact(perFollowUp) : '–'} />
        <Fact label="Calls to book" value={withBooking.length ? avgAttempts.toFixed(1) : '–'} />
      </div>
      <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Biggest bills</p>
      {top.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">No completed job cards yet.</p>
      ) : (
        <ul className="space-y-2.5">
          {top.map((r, i) => (
            <li key={r.cycle_id} className="flex items-center gap-3 text-sm">
              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{r.customer.name}</span>
              <b className="font-semibold tabular-nums">{formatINR(r.billed_amount)}</b>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-2/70 px-3 py-2.5">
      <p className="text-[0.6875rem] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold leading-none tabular-nums">{value}</p>
    </div>
  )
}

/* ---------------------------------------------------------- win-back list */

/** People who were contacted but never booked: the best next calls to make. */
export function WinBackPanel({ report }: { report: MonthlyReport }) {
  const list = report.records
    .filter((r) => !r.booked_date && (r.last_result === 'no_answer' || r.last_result === 'call_later'))
    .sort((a, b) => b.attempts - a.attempts)
  const shown = list.slice(0, 6)
  return (
    <Panel
      title="Win-back list"
      description={
        list.length
          ? `${list.length} contacted but not booked. Worth another try.`
          : 'Everyone contacted this month has been booked or closed.'
      }
      action={
        list.length > 0 ? (
          <span className="rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-800 dark:text-amber-300">{list.length}</span>
        ) : undefined
      }
    >
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nothing to chase. Nice work.</p>
      ) : (
        <ul className="grid gap-x-8 gap-y-1 md:grid-cols-2">
          {shown.map((r) => {
            const meta = RESULT_META[r.last_result]
            return (
              <li key={r.cycle_id} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/50">
                <Avatar name={r.customer.name} size="md" />
                <div className="min-w-0 flex-1">
                  <Link to={`/customers/${r.customer.id}`} className="block truncate text-sm font-semibold hover:text-primary">
                    {r.customer.name}
                  </Link>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    <meta.icon className="mr-1 inline size-3 align-[-1px]" />
                    {meta.label} · {r.attempts} attempt{r.attempts === 1 ? '' : 's'} · {r.vehicle.model}
                  </p>
                </div>
                <ContactButtons compact target={{ customer: r.customer, vehicle: r.vehicle }} />
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
