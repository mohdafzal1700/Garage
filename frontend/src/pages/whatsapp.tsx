import { Check, CheckCheck, ExternalLink, Eye, Reply, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/layout/app-shell'
import { Card } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { BulkTab } from '@/features/whatsapp/bulk-tab'
import { ConnectionTab } from '@/features/whatsapp/connection-tab'
import { EventsTab } from '@/features/whatsapp/events-tab'
import { HistoryTab } from '@/features/whatsapp/history-tab'
import { InboxTab } from '@/features/whatsapp/inbox-tab'
import { SendTab } from '@/features/whatsapp/send-tab'
import { TemplatesTab } from '@/features/whatsapp/templates-tab'
import { ConnectionBadge, rupees } from '@/features/whatsapp/wa-meta'
import type { WaCounters } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { useMe } from '@/queries/auth'
import { useWaOverview } from '@/queries/whatsapp'

const TABS = [
  { id: 'send', label: 'Send' },
  { id: 'bulk', label: 'Bulk' },
  { id: 'events', label: 'Event messages' },
  { id: 'history', label: 'History' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'templates', label: 'Templates' },
  { id: 'connection', label: 'Connection' },
] as const

type TabId = (typeof TABS)[number]['id']

const COUNTERS: { key: keyof WaCounters; label: string; icon: LucideIcon; tone: string }[] = [
  { key: 'sent', label: 'Sent', icon: Check, tone: 'bg-slate-100 text-slate-600' },
  { key: 'delivered', label: 'Delivered', icon: CheckCheck, tone: 'bg-sky-100 text-sky-700' },
  { key: 'read', label: 'Read', icon: Eye, tone: 'bg-emerald-100 text-emerald-700' },
  { key: 'failed', label: 'Failed', icon: TriangleAlert, tone: 'bg-rose-100 text-rose-700' },
  { key: 'replies', label: 'Replies', icon: Reply, tone: 'bg-violet-100 text-violet-700' },
  { key: 'opened', label: 'Opened in WhatsApp', icon: ExternalLink, tone: 'bg-amber-100 text-amber-700' },
]

export default function WhatsAppPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : 'send'
  const owner = useMe().data?.role === 'owner'
  const overview = useWaOverview()

  return (
    <div>
      <PageHeader
        title="WhatsApp"
        description="Send reminders, receipts and links from your WhatsApp number, and see who read them and who replied."
        actions={overview.data && <ConnectionBadge config={overview.data.config} />}
      />

      {overview.isError ? (
        <ErrorState error={overview.error} onRetry={() => overview.refetch()} />
      ) : overview.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : (
        <div className="space-y-6">
          <section aria-label="Last 30 days">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {COUNTERS.map((c) => (
                <Card key={c.key} className="flex items-center gap-3 p-4">
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', c.tone)}>
                    <c.icon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-2xl font-semibold leading-none tabular-nums">{overview.data.counters[c.key]}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{c.label}</p>
                  </div>
                </Card>
              ))}
            </div>
            <p className="mt-2.5 px-1 text-xs text-muted-foreground">
              Last 30 days · message cost {rupees(overview.data.cost_month)} · {overview.data.returned} messaged customers came in for service
            </p>
          </section>

          <div className="-mx-4 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0">
            <Segmented
              value={tab}
              onChange={(id) => setParams({ tab: id }, { replace: true })}
              label="WhatsApp sections"
              options={TABS.map((t) => ({
                value: t.id,
                label: t.label,
                count: t.id === 'inbox' && overview.data.unread_replies > 0 ? overview.data.unread_replies : undefined,
              }))}
            />
          </div>

          <div>
            {tab === 'send' && <SendTab config={overview.data.config} />}
            {tab === 'bulk' && <BulkTab config={overview.data.config} />}
            {tab === 'events' && <EventsTab config={overview.data.config} owner={owner} />}
            {tab === 'history' && <HistoryTab />}
            {tab === 'inbox' && <InboxTab config={overview.data.config} />}
            {tab === 'templates' && <TemplatesTab owner={owner} />}
            {tab === 'connection' && <ConnectionTab config={overview.data.config} owner={owner} />}
          </div>
        </div>
      )}
    </div>
  )
}
