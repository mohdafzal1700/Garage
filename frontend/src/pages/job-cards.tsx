import { ClipboardList, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { PageHeader } from '@/components/layout/app-shell'
import { TONE_ICON } from '@/lib/tones'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { useActions } from '@/features/actions/context'
import { JobCardItem } from '@/features/jobcards/job-card-item'
import type { JobStatus } from '@/lib/api/types'
import { JOB_STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { useJobCardCounts, useJobCards } from '@/queries/operations'

const BOARD: JobStatus[] = ['open', 'in_progress', 'completed']
const ALL: JobStatus[] = ['open', 'in_progress', 'completed', 'cancelled']

export default function JobCardsPage() {
  const actions = useActions()
  const counts = useJobCardCounts().data
  const [search, setSearch] = useState('')
  const deferred = useDeferredValue(search.trim())
  const [view, setView] = useState<'board' | 'list'>('board')
  const [status, setStatus] = useState<JobStatus>('open')

  return (
    <div>
      <PageHeader
        title="Job cards"
        description="Open a job when the vehicle arrives. Completing a periodic service schedules the next one."
        actions={
          <Button onClick={() => actions.newJobCard()}>
            <Plus /> New job card
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Job number, vehicle number or customer"
            className="pl-10"
            aria-label="Search job cards"
          />
        </div>
        <div className={cn('-mx-4 overflow-x-auto px-4 scrollbar-none lg:mx-0 lg:px-0', view === 'board' && 'lg:hidden')}>
          <Segmented
            value={status}
            onChange={setStatus}
            label="Job status"
            options={ALL.map((s) => ({ value: s, label: JOB_STATUS_META[s].label, count: counts?.[s] }))}
          />
        </div>
        <Segmented
          className="hidden lg:inline-flex"
          value={view}
          onChange={setView}
          label="Layout"
          options={[
            { value: 'board', label: 'Board', icon: <LayoutGrid /> },
            { value: 'list', label: 'List', icon: <List /> },
          ]}
        />
      </div>

      {/* Phones and list view: one status at a time */}
      <div className={cn(view === 'board' && 'lg:hidden')}>
        <JobColumn status={status} search={deferred} layout="grid" />
      </div>

      {/* Desktop board: the workshop at a glance */}
      {view === 'board' && (
        <div className="hidden gap-5 lg:grid lg:grid-cols-3">
          {BOARD.map((s) => {
            const meta = JOB_STATUS_META[s]
            return (
              <section key={s} className="min-w-0 rounded-3xl glass-tray p-3">
                <header className="mb-3 flex items-center gap-2 px-1.5 pt-1">
                  <span className={cn('grid size-7 place-items-center rounded-lg', TONE_ICON[meta.tone])}>
                    <meta.icon className="size-4" />
                  </span>
                  <h2 className="text-sm font-semibold">{meta.label}</h2>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground ring-1 ring-border">
                    {counts?.[s] ?? '–'}
                  </span>
                </header>
                <JobColumn status={s} search={deferred} layout="stack" />
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

function JobColumn({ status, search, layout }: { status: JobStatus; search: string; layout: 'grid' | 'stack' }) {
  const query = useJobCards(status, search)
  const actions = useActions()
  const jobs = query.data?.pages.flatMap((p) => p.results) ?? []

  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  if (query.isPending) {
    return (
      <div className={cn('gap-3', layout === 'grid' ? 'grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' : 'flex flex-col')}>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    )
  }
  if (jobs.length === 0) {
    return layout === 'stack' ? (
      <p className="rounded-2xl border border-dashed border-border-strong/70 px-4 py-8 text-center text-sm text-muted-foreground">
        {search ? 'No match' : status === 'completed' ? 'Nothing completed yet' : 'Empty'}
      </p>
    ) : (
      <EmptyState
        icon={<ClipboardList />}
        title={search ? `No job cards match “${search}”` : `No ${JOB_STATUS_META[status].label.toLowerCase()} job cards`}
        description={status === 'open' ? 'When a vehicle arrives, open a job card for it.' : undefined}
        action={
          status === 'open' && !search ? (
            <Button variant="secondary" onClick={() => actions.newJobCard()}>
              <Plus /> New job card
            </Button>
          ) : undefined
        }
      />
    )
  }
  return (
    <div className={cn('transition-opacity', query.isPlaceholderData && 'opacity-60')}>
      <div className={cn('gap-3', layout === 'grid' ? 'grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' : 'flex flex-col')}>
        {jobs.map((job) => (
          <JobCardItem key={job.id} job={job} />
        ))}
      </div>
      {query.hasNextPage && (
        <div className="mt-3 flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
            Load more
          </Button>
        </div>
      )}
    </div>
  )
}
