import {
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  IndianRupee,
  PhoneCall,
  Printer,
  Search,
  Table2,
  Target,
  Trophy,
  UserRoundX,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Plate } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { ErrorState } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { WhatsAppResultsPanel } from '@/features/whatsapp/results-panel'
import {
  ChartLegend,
  CoveragePanel,
  DailyChart,
  FunnelPanel,
  KpiTile,
  Panel,
  GoalPanel,
  ResultsPanel,
  RevenuePanel,
  StaffPanel,
  WeekdayPanel,
  WinBackPanel,
} from '@/features/reports/report-parts'
import type { ReportRecord } from '@/lib/api/types'
import { monthKey, parseISODate, shiftMonth, todayISO } from '@/lib/dates'
import { saveCsv } from '@/lib/download'
import { formatDate, formatDay, formatINR, formatMonth, formatNumber, formatPhone } from '@/lib/format'
import { RESULT_META } from '@/lib/status'
import { cn, percent, toNumber } from '@/lib/utils'
import { vehicleLabel } from '@/lib/vehicle'
import { useMonthlyReport } from '@/queries/admin'

const DATE_FMT = 'dd/MM/yyyy'

type Stage = 'all' | 'booked' | 'came_in' | 'not_booked'
type Sort = 'recent' | 'billed' | 'attempts'

export default function ReportsPage() {
  const current = monthKey(todayISO())
  const [month, setMonth] = useState(current)
  const [chartAsTable, setChartAsTable] = useState(false)
  const [stage, setStage] = useState<Stage>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [query, setQuery] = useState('')
  const report = useMonthlyReport(month)
  const data = report.data
  const last = shiftMonth(current, -1)

  const records = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/\s+/g, '')
    const list = (data?.records ?? []).filter((r) => {
      if (stage === 'booked' && !r.booked_date) return false
      if (stage === 'came_in' && !r.came_in_date) return false
      if (stage === 'not_booked' && r.booked_date) return false
      if (!q) return true
      return [r.customer.name, r.customer.phone, r.vehicle.registration_number, r.vehicle.model, r.staff.join('')]
        .join('')
        .toLowerCase()
        .replace(/\s+/g, '')
        .includes(q)
    })
    if (sort === 'billed') list.sort((a, b) => toNumber(b.billed_amount) - toNumber(a.billed_amount))
    if (sort === 'attempts') list.sort((a, b) => b.attempts - a.attempts)
    return list
  }, [data, stage, sort, query])

  // Plain-language read-outs, so nobody has to study the charts to know how the month is going.
  const insights = useMemo(() => {
    if (!data) return []
    const t = data.totals
    const items: { icon: LucideIcon; label: string; value: ReactNode; detail: string }[] = []
    items.push({
      icon: Target,
      label: 'Conversion',
      value: `${percent(t.booked, t.followed_up)}%`,
      detail: `${t.booked} of ${t.followed_up} followed-up customers booked`,
    })
    const best = [...data.daily].sort((a, b) => b.total - a.total)[0]
    if (best && best.total > 0) {
      items.push({ icon: CalendarDays, label: 'Busiest day', value: formatDay(best.date), detail: `${best.total} follow-ups, ${best.booked} booked` })
    }
    const top = [...data.staff].sort((a, b) => b.booked - a.booked || b.followups - a.followups)[0]
    if (top) {
      items.push({ icon: Trophy, label: 'Top performer', value: top.name.split(' ')[0] ?? top.name, detail: `${top.booked} bookings, ${percent(top.booked, top.followups)}% rate` })
    }
    const left = Math.max(0, data.due_in_month - data.due_contacted)
    items.push({
      icon: UserRoundX,
      label: 'Not yet contacted',
      value: String(left),
      detail: left ? `of ${data.due_in_month} due this month` : 'everyone due has been contacted',
    })
    return items
  }, [data])

  const exportCsv = () =>
    data &&
    saveCsv(
      `follow-up-report-${month}.csv`,
      ['Customer', 'Phone', 'Vehicle number', 'Vehicle', 'First contact', 'Attempts', 'Last result', 'Booked for', 'Came in', 'Billed (INR)', 'Staff'],
      records.map((r) => [
        r.customer.name,
        formatPhone(r.customer.phone),
        r.vehicle.registration_number,
        vehicleLabel(r.vehicle),
        r.first_contact.slice(0, 10),
        r.attempts,
        RESULT_META[r.last_result].label,
        r.booked_date ?? '',
        r.came_in_date ?? '',
        r.billed_amount ?? '',
        r.staff.join('; '),
      ]),
    )

  return (
    <div className="space-y-6">
      {/* ---------------------------------------------------------- banner */}
      <header className="glass-card relative overflow-hidden rounded-xl border px-6 py-5 sm:px-7">
        <div aria-hidden className="pointer-events-none absolute -left-10 -top-16 size-56 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="flex h-6 items-center gap-2 text-sm font-medium text-muted-foreground">
              <CalendarDays className="size-4 text-primary" />
              Monthly report
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{formatMonth(month)}</h1>
            <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
              Customers followed up, booked, came in, and the amount billed after follow-up.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <div className="flex items-center rounded-lg border border-border bg-surface p-1 shadow-card">
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
                <ChevronLeft />
              </Button>
              <span className="min-w-28 text-center text-sm font-semibold">{formatMonth(month)}</span>
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= current} aria-label="Next month">
                <ChevronRight />
              </Button>
            </div>
            <Segmented
              size="sm"
              label="Quick month"
              value={month === current ? 'this' : month === last ? 'last' : 'other'}
              onChange={(v) => v !== 'other' && setMonth(v === 'this' ? current : last)}
              options={[
                { value: 'this', label: 'This month' },
                { value: 'last', label: 'Last month' },
              ]}
            />
            <Button variant="secondary" size="md" className="h-10 rounded-lg" onClick={() => window.print()} disabled={!data}>
              <Printer /> Print
            </Button>
            <Button variant="secondary" size="md" className="h-10 rounded-lg" onClick={exportCsv} disabled={!data}>
              <Download /> Export CSV
            </Button>
          </div>
        </div>

        {insights.length > 0 && (
          <dl className="relative mt-5 grid grid-cols-2 gap-y-4 border-t border-border/70 pt-4 lg:grid-cols-4 lg:divide-x lg:divide-border/70">
            {insights.map((i, idx) => (
              <div key={i.label} className={cn('flex items-start gap-3 pr-4', idx > 0 && 'lg:pl-5')}>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <i.icon className="size-[1.125rem]" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">{i.label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold leading-tight tracking-tight">{i.value}</dd>
                  <p className="mt-0.5 text-xs text-subtle">{i.detail}</p>
                </div>
              </div>
            ))}
          </dl>
        )}
      </header>

      {report.isError ? (
        <ErrorState error={report.error} onRetry={() => report.refetch()} />
      ) : !data ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-40 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-xl" />
        </div>
      ) : (
        <div className={cn('space-y-6 transition-opacity', report.isPlaceholderData && 'opacity-60')}>
          {/* ------------------------------------------------------- KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiTile
              label="Followed up"
              icon={<PhoneCall />}
              accent="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
              value={formatNumber(data.totals.followed_up)}
              current={data.totals.followed_up}
              previous={data.previous.followed_up}
              previousLabel={`${formatNumber(data.previous.followed_up)} last month`}
              sub={`${data.followups_logged} calls & messages logged`}
            />
            <KpiTile
              label="Booked"
              icon={<CalendarCheck />}
              accent="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              value={formatNumber(data.totals.booked)}
              current={data.totals.booked}
              previous={data.previous.booked}
              previousLabel={`${formatNumber(data.previous.booked)} last month`}
              sub={`${percent(data.totals.booked, data.totals.followed_up)}% of followed up`}
            />
            <KpiTile
              label="Came in"
              icon={<Wrench />}
              accent="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
              value={formatNumber(data.totals.came_in)}
              current={data.totals.came_in}
              previous={data.previous.came_in}
              previousLabel={`${formatNumber(data.previous.came_in)} last month`}
              sub={`${percent(data.totals.came_in, data.totals.booked)}% of booked`}
            />
            <KpiTile
              label="Billed after follow-up"
              icon={<IndianRupee />}
              accent="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
              value={formatINR(data.totals.billed_amount)}
              current={toNumber(data.totals.billed_amount)}
              previous={toNumber(data.previous.billed_amount)}
              previousLabel={`${formatINR(data.previous.billed_amount)} last month`}
              sub="Completed job cards only"
            />
          </div>

          <WhatsAppResultsPanel month={month} />

          {/* ------------------------------------ goal, coverage, best day */}
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <GoalPanel
              key={month}
              booked={data.totals.booked}
              previousBooked={data.previous.booked}
              isCurrentMonth={month === current}
              dayOfMonth={parseISODate(todayISO()).getDate()}
              daysInMonth={new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()}
            />
            <CoveragePanel report={data} />
            <WeekdayPanel report={data} />
          </div>

          {/* ------------------------------------------ funnel + daily chart */}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
            <FunnelPanel report={data} />
            <Panel
              title="Follow-ups per day"
              description={`${formatMonth(month)} · ${data.followups_logged} logged`}
              action={
                <div className="flex items-center gap-3">
                  {!chartAsTable && <ChartLegend />}
                  <Button variant="ghost" size="sm" onClick={() => setChartAsTable((t) => !t)} aria-pressed={chartAsTable}>
                    <Table2 /> {chartAsTable ? 'Chart' : 'Table'}
                  </Button>
                </div>
              }
            >
              <DailyChart daily={data.daily} asTable={chartAsTable} />
            </Panel>
          </div>

          {/* ------------------------------------- results, team, coverage */}
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <ResultsPanel report={data} />
            <StaffPanel report={data} />
            <RevenuePanel report={data} />
          </div>

          <WinBackPanel report={data} />

          {/* ---------------------------------------------------- records */}
          <Panel
            title="The records behind the numbers"
            description={`${records.length} of ${data.records.length} service cycles contacted this month`}
          >
            <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
              <div className="relative w-full min-w-56 sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find by name, phone, plate or staff"
                  aria-label="Find in records"
                  className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-9 text-sm outline-none transition-colors placeholder:text-subtle focus:border-primary/50"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
              <Segmented
                size="sm"
                value={stage}
                onChange={setStage}
                label="Stage"
                options={[
                  { value: 'all', label: 'All', count: data.records.length },
                  { value: 'booked', label: 'Booked', count: data.records.filter((r) => r.booked_date).length },
                  { value: 'came_in', label: 'Came in', count: data.records.filter((r) => r.came_in_date).length },
                  { value: 'not_booked', label: 'Not booked', count: data.records.filter((r) => !r.booked_date).length },
                ]}
              />
              <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                Sort
                <Segmented
                  size="sm"
                  value={sort}
                  onChange={setSort}
                  label="Sort records"
                  options={[
                    { value: 'recent', label: 'Recent' },
                    { value: 'billed', label: 'Billed' },
                    { value: 'attempts', label: 'Attempts' },
                  ]}
                />
              </div>
            </div>
            <RecordsTable records={records} />
          </Panel>

          <p className="text-xs leading-relaxed text-muted-foreground">
            <b>How this is counted:</b> unique service cycles contacted in the selected month. “Booked” and “Came in” follow those
            same cycles, even if the visit was later. Billed is the total of their completed job cards. This is billing, not
            profit, and some customers may have come in anyway.{' '}
            <Link to="/today" className="font-medium text-primary hover:underline print:hidden">
              Go to today's list
            </Link>
          </p>
        </div>
      )}
    </div>
  )
}

function RecordsTable({ records }: { records: ReportRecord[] }) {
  const [limit, setLimit] = useState(15)
  const navigate = useNavigate()
  if (records.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">No records match.</p>
  return (
    <>
      <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
        <table className="w-full min-w-[68rem] whitespace-nowrap text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              <th className="pb-3 pr-4 text-left font-medium">Customer</th>
              <th className="pb-3 pr-4 text-left font-medium">Vehicle no.</th>
              <th className="pb-3 pr-4 text-left font-medium">Make</th>
              <th className="pb-3 pr-4 text-left font-medium">Model</th>
              <th className="pb-3 pr-4 text-left font-medium">First contact</th>
              <th className="pb-3 pr-4 text-right font-medium">Attempts</th>
              <th className="pb-3 pr-4 text-left font-medium">Staff</th>
              <th className="pb-3 pr-4 text-left font-medium">Last result</th>
              <th className="pb-3 pr-4 text-left font-medium">Booked for</th>
              <th className="pb-3 pr-4 text-left font-medium">Came in</th>
              <th className="pb-3 text-right font-medium">Billed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {records.slice(0, limit).map((r) => {
              const meta = RESULT_META[r.last_result]
              const dash = <span className="text-subtle">—</span>
              return (
                <tr
                  key={r.cycle_id}
                  tabIndex={0}
                  onClick={() => navigate(`/customers/${r.customer.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && navigate(`/customers/${r.customer.id}`)}
                  className="cursor-pointer align-middle transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                >
                  <td className="py-3 pr-4 font-medium">{r.customer.name}</td>
                  <td className="py-3 pr-4">
                    <Plate value={r.vehicle.registration_number} size="xs" />
                  </td>
                  <td className="py-3 pr-4 text-muted-foreground">{r.vehicle.make || dash}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{r.vehicle.model || dash}</td>
                  <td className="py-3 pr-4">{formatDate(r.first_contact.slice(0, 10), DATE_FMT)}</td>
                  <td className="py-3 pr-4 text-right">{r.attempts}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{r.staff.join(', ') || dash}</td>
                  <td className="py-3 pr-4">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </td>
                  <td className="py-3 pr-4">{r.booked_date ? formatDate(r.booked_date, DATE_FMT) : dash}</td>
                  <td className="py-3 pr-4">{r.came_in_date ? formatDate(r.came_in_date, DATE_FMT) : dash}</td>
                  <td className="py-3 text-right font-semibold">
                    {r.billed_amount ? formatINR(r.billed_amount) : <span className="font-normal text-subtle">—</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {records.length > limit && (
        <div className="mt-4 flex justify-center print:hidden">
          <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 20)}>
            Show more ({records.length - limit})
          </Button>
        </div>
      )}
    </>
  )
}
