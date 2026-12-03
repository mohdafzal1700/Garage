import { format } from 'date-fns'
import { ArrowDownRight, ArrowUpRight, ListChecks, Minus, Moon, PartyPopper, PhoneCall, Plus, Search, Sun, Sunrise, TrendingUp, X, type LucideIcon } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { TONE_ICON } from '@/lib/tones'
import { EmptyState, ErrorState, ProgressRing } from '@/components/ui/feedback'
import { CardListSkeleton, Skeleton } from '@/components/ui/skeleton'
import { NextDaysCard, ProgressCard, RecentActivityCard, UpNextCard } from '@/features/today/today-rail'
import { TodayCard } from '@/features/today/today-card'
import type { TodayBucket, TodayItem, TodayResponse } from '@/lib/api/types'
import { addDaysISO, monthKey, parseISODate, todayISO } from '@/lib/dates'
import { BUCKET_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/feedback'
import { toTarget } from '@/features/today/today-card'
import { useActions } from '@/features/actions/context'
import { useIsOwner, useMe } from '@/queries/auth'
import { useMonthlyReport } from '@/queries/admin'
import { useToday } from '@/queries/operations'

type Filter = 'all' | TodayBucket

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function sectionsOf(data: TodayResponse): { bucket: TodayBucket; items: TodayItem[] }[] {
  return [
    { bucket: 'overdue', items: data.overdue },
    { bucket: 'callback', items: data.callbacks },
    { bucket: 'arriving', items: data.arriving },
    { bucket: 'upcoming', items: data.upcoming },
  ]
}

type Sort = 'urgent' | 'name'

function delta(now: number, before: number): number | null {
  if (before === 0) return now === 0 ? 0 : null
  return Math.round(((now - before) / before) * 100)
}

function Trend({ label, value, change, note }: { label: string; value: number; change: number | null; note: string }) {
  const up = change !== null && change > 0
  const down = change !== null && change < 0
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus
  return (
    <div className="lg:pl-6">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl font-semibold leading-none tabular-nums tracking-tight">{value}</span>
        <span
          className={cn(
            'inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums',
            up && 'text-emerald-600 dark:text-emerald-400',
            down && 'text-rose-600 dark:text-rose-400',
            !up && !down && 'text-subtle',
          )}
        >
          <Icon className="size-3.5" />
          {change === null ? 'new' : `${Math.abs(change)}%`}
        </span>
      </dd>
      <p className="mt-0.5 text-[0.6875rem] text-subtle">{note}</p>
    </div>
  )
}

function matches(item: TodayItem, q: string) {
  if (!q) return true
  const hay = [item.customer.name, item.customer.phone, item.vehicle.registration_number, item.vehicle.make, item.vehicle.model]
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, '')
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((part) => hay.includes(part))
}

export default function TodayPage() {
  const today = useToday()
  const me = useMe().data
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('urgent')
  const searchRef = useRef<HTMLInputElement>(null)
  const actions = useActions()
  const isOwner = useIsOwner()
  const report = useMonthlyReport(monthKey(todayISO()), isOwner).data
  const [hello] = useState(greeting)
  const GreetingIcon = hello === 'Good morning' ? Sunrise : hello === 'Good afternoon' ? Sun : Moon
  const firstName = me?.full_name.split(' ')[0] ?? ''

  // "/" jumps to the list search, like most tools people already know.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && t?.tagName !== 'INPUT' && t?.tagName !== 'TEXTAREA' && !t?.isContentEditable) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const data = today.data
  const q = query.trim()
  const sections = useMemo(() => {
    if (!data) return []
    return sectionsOf(data).map((sec) => {
      const items = sec.items.filter((i) => matches(i, q))
      return { ...sec, items: sort === 'name' ? [...items].sort((a, b) => a.customer.name.localeCompare(b.customer.name)) : items }
    })
  }, [data, q, sort])

  // After every hook: returning earlier changes the hook count and crashes the page.
  if (today.isError) return <ErrorState error={today.error} onRetry={() => today.refetch()} />

  const remaining = data ? data.overdue.length + data.callbacks.length + data.upcoming.length : 0
  const total = sections.reduce((n, s) => n + s.items.length, 0)
  const nextUp = data ? [...data.overdue, ...data.callbacks].find((i) => !i.customer.do_not_contact) : undefined
  const callNext = () => {
    if (!nextUp) return
    actions.call({ customer: nextUp.customer, vehicle: nextUp.vehicle, dueDate: nextUp.due_date, followUp: toTarget(nextUp) })
  }
  // Month-on-month and day-on-day feedback, from the monthly report (owner only).
  const followChange = report ? delta(report.totals.followed_up, report.previous.followed_up) : null
  const bookedChange = report ? delta(report.totals.booked, report.previous.booked) : null
  const dayTotal = (d: string) => report?.daily.find((x) => x.date === d)?.total ?? 0
  const todayCalls = data ? dayTotal(data.date) : 0
  const yesterdayCalls = data ? dayTotal(addDaysISO(data.date, -1)) : 0
  const feedback =
    bookedChange === null
      ? 'Bookings are new this month. Nice start.'
      : bookedChange > 0
        ? `Bookings are up ${bookedChange}% on last month. Keep it going.`
        : bookedChange < 0
          ? `Bookings are down ${Math.abs(bookedChange)}% on last month. Callbacks first today.`
          : 'Bookings are level with last month.'
  const visible = filter === 'all' ? sections : sections.filter((s) => s.bucket === filter)

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
      <div className="min-w-0">
        <header className="glass-card relative mb-7 overflow-hidden rounded-xl border px-6 py-5 sm:px-7">
          <div aria-hidden className="pointer-events-none absolute -left-10 -top-16 size-56 rounded-full bg-primary/15 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-20 right-24 size-56 rounded-full bg-violet-400/15 blur-3xl" />

          <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="min-w-0">
              <p className="flex h-6 items-center gap-2 text-sm font-medium text-muted-foreground">
                {data && (
                  <>
                    <GreetingIcon className="size-4 text-amber-500" />
                    {format(parseISODate(data.date), 'EEEE, d MMMM')}
                  </>
                )}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                {hello}, {firstName}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {data && (
                <ProgressRing
                  className="xl:hidden"
                  value={data.done_today / Math.max(1, data.done_today + remaining)}
                  size={60}
                  stroke={6}
                >
                  <span className="text-center leading-none">
                    <span className="block text-sm font-semibold">{data.done_today}</span>
                    <span className="text-[0.5625rem] uppercase tracking-wide text-subtle">done</span>
                  </span>
                </ProgressRing>
              )}
              <Button variant="secondary" size="md" className="h-11 min-w-40 rounded-lg" onClick={() => actions.newJobCard()}>
                <Plus /> New job card
              </Button>
              <Button
                variant="call"
                size="md"
                className="h-11 min-w-40 rounded-lg"
                disabled={!nextUp}
                onClick={callNext}
                title={nextUp ? `Call ${nextUp.customer.name}` : undefined}
              >
                <PhoneCall /> Call next
              </Button>
            </div>
          </div>

          {report && (
            <dl className="relative mt-5 grid grid-cols-2 gap-y-4 border-t border-border/70 pt-4 lg:grid-cols-4 lg:divide-x lg:divide-border/70">
              <div className="col-span-2 flex items-start gap-2.5 pr-6 lg:col-span-1">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <TrendingUp className="size-4" />
                </span>
                <p className="text-sm leading-snug text-muted-foreground">{feedback}</p>
              </div>
              <Trend label="Follow-ups this month" value={report.totals.followed_up} change={followChange} note="vs last month" />
              <Trend label="Booked this month" value={report.totals.booked} change={bookedChange} note="vs last month" />
              <Trend
                label="Calls today"
                value={todayCalls}
                change={delta(todayCalls, yesterdayCalls)}
                note={`vs ${yesterdayCalls} yesterday`}
              />
            </dl>
          )}
        </header>

        <div className="mb-8 flex flex-wrap items-center gap-3">
        <div className="glass-bar flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl border border-white/70 p-1 shadow-card scrollbar-none" role="tablist" aria-label="Filter the Today list">
          <FilterTab active={filter === 'all'} onClick={() => setFilter('all')} label="All" count={data ? total : undefined} icon={ListChecks} />
          {sections.map((s) => (
            <FilterTab
              key={s.bucket}
              active={filter === s.bucket}
              onClick={() => setFilter(s.bucket)}
              label={BUCKET_META[s.bucket].label}
              count={s.items.length}
              icon={BUCKET_META[s.bucket].icon}
            />
          ))}
        </div>

          <div className="relative ml-auto w-full min-w-56 sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && (setQuery(''), e.currentTarget.blur())}
              placeholder="Find by name, phone or plate"
              aria-label="Find in this list"
              className="glass-bar h-12 w-full rounded-2xl border border-white/70 pl-10 pr-10 text-sm shadow-card outline-none transition-colors placeholder:text-subtle focus:border-primary/50"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            ) : (
              <Kbd className="absolute right-3 top-1/2 -translate-y-1/2">/</Kbd>
            )}
          </div>

          <div className="glass-bar flex gap-1 rounded-2xl border border-white/70 p-1 shadow-card" role="group" aria-label="Sort">
            {([['urgent', 'Most urgent'], ['name', 'A–Z']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSort(id)}
                aria-pressed={sort === id}
                className={cn(
                  'h-10 rounded-xl px-3.5 text-sm font-medium transition-all',
                  sort === id ? 'bg-surface text-foreground shadow-card ring-1 ring-border' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {!data ? (
          <CardListSkeleton rows={4} />
        ) : total === 0 && q ? (
          <EmptyState
            icon={<Search />}
            title="No match"
            description={`Nobody in today's list matches “${q}”. Try a name, a phone number or part of a plate.`}
          />
        ) : total === 0 ? (
          <EmptyState
            icon={<PartyPopper />}
            title="All caught up"
            description="No one is overdue, no callbacks are pending and nothing is due this week."
          />
        ) : (
          <div className="space-y-10">
            {visible.map((s) => (
              <Section key={s.bucket} bucket={s.bucket} items={s.items} windowDays={data.window_days} showEmpty={filter !== 'all'} />
            ))}
          </div>
        )}
      </div>

      <aside className="hidden space-y-4 xl:block">
        {data ? (
          <div className="sticky top-24 space-y-5">
            <ProgressCard data={data} />
            <UpNextCard data={data} />
            <NextDaysCard data={data} />
            <RecentActivityCard data={data} />
          </div>
        ) : (
          <>
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-52 rounded-2xl" />
          </>
        )}
      </aside>
    </div>
  )
}

function FilterTab({
  active,
  onClick,
  label,
  count,
  icon: Icon,
}: {
  active: boolean
  onClick: () => void
  label: string
  count?: number
  icon: LucideIcon
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition-all',
        active
          ? 'bg-surface text-foreground shadow-card ring-1 ring-border'
          : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
      )}
    >
      <Icon className={cn('size-4', active ? 'text-primary' : 'text-subtle')} />
      {label}
      <span
        className={cn(
          'min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums',
          active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        {count ?? '–'}
      </span>
    </button>
  )
}

function Section({
  bucket,
  items,
  windowDays,
  showEmpty,
}: {
  bucket: TodayBucket
  items: TodayItem[]
  windowDays: number
  showEmpty: boolean
}) {
  const meta = BUCKET_META[bucket]
  if (items.length === 0 && !showEmpty) return null
  return (
    <section aria-labelledby={`sec-${bucket}`}>
      <div className="mb-4 flex items-center gap-3">
        <span className={cn('grid size-8 place-items-center rounded-xl', TONE_ICON[meta.tone])}>
          <meta.icon className="size-[1.125rem]" />
        </span>
        <h2 id={`sec-${bucket}`} className="text-base font-semibold tracking-tight">
          {bucket === 'upcoming' ? `Due in the next ${windowDays} days` : meta.title}
        </h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
          {items.length}
        </span>
        <span className="h-px flex-1 bg-border" aria-hidden />
      </div>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border-strong/70 px-4 py-6 text-center text-sm text-muted-foreground">
          {meta.empty}
        </p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] gap-3 lg:grid-cols-[repeat(auto-fill,minmax(22rem,1fr))]">
          {/* Column count follows the card size in rem, so it adapts to the app scale like real zoom. */}
          <AnimatePresence mode="popLayout" initial={false}>
            {items.map((item) => (
              <TodayCard key={item.cycle_id} item={item} />
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  )
}
