import { CalendarCheck, PhoneCall, PhoneIncoming, PhoneMissed, MessageCircleMore, PhoneOff, type LucideIcon } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/layout/app-shell'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { CallLogTab } from '@/features/voice/log-tab'
import { ScriptsTab } from '@/features/voice/scripts-tab'
import { PhoneSetupTab } from '@/features/voice/setup-tab'
import { StartCallsTab } from '@/features/voice/start-tab'
import { rupees } from '@/features/whatsapp/wa-meta'
import { formatPhone } from '@/lib/format'
import type { VoiceCounters } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { useMe } from '@/queries/auth'
import { useVoiceOverview } from '@/queries/voice'
import { useWaOverview } from '@/queries/whatsapp'

const TABS = [
  { id: 'start', label: 'Start calls' },
  { id: 'log', label: 'Call log' },
  { id: 'scripts', label: 'Scripts' },
  { id: 'setup', label: 'Phone setup' },
] as const

type TabId = (typeof TABS)[number]['id']

const COUNTERS: { key: keyof VoiceCounters; label: string; icon: LucideIcon; tone: string }[] = [
  { key: 'placed', label: 'Calls placed', icon: PhoneCall, tone: 'bg-slate-100 text-slate-600' },
  { key: 'answered', label: 'Answered', icon: PhoneIncoming, tone: 'bg-emerald-100 text-emerald-700' },
  { key: 'pressed_1', label: 'Pressed 1 (book)', icon: CalendarCheck, tone: 'bg-sky-100 text-sky-700' },
  { key: 'opted_out', label: 'Pressed 9 (stop)', icon: PhoneOff, tone: 'bg-rose-100 text-rose-700' },
  { key: 'no_answer', label: 'No answer', icon: PhoneMissed, tone: 'bg-amber-100 text-amber-700' },
  { key: 'fallback_sent', label: 'WhatsApp fallback', icon: MessageCircleMore, tone: 'bg-violet-100 text-violet-700' },
]

export default function VoicePage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : 'start'
  const owner = useMe().data?.role === 'owner'
  const overview = useVoiceOverview()
  const whatsapp = useWaOverview().data

  const go = (id: TabId) => setParams({ tab: id }, { replace: true })

  return (
    <div>
      <PageHeader
        title="Voice calls"
        description="A short prepared call in the owner’s voice. The customer presses 1 to book or 9 to stop. Unanswered calls get a WhatsApp message."
        actions={
          overview.data && (
            <span className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium', overview.data.config.connected ? 'border-emerald-500/30 bg-emerald-50 text-emerald-800' : 'border-border bg-muted text-muted-foreground')}>
              <span className={cn('size-2 rounded-full', overview.data.config.connected ? 'bg-emerald-500' : 'bg-slate-400')} />
              {overview.data.config.connected ? 'Connected' : 'Not connected'} · {formatPhone(overview.data.config.caller_number)}
            </span>
          )
        }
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
            <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-muted-foreground">
              <span>Last 30 days · {overview.data.answer_rate}% answered · call cost {rupees(overview.data.cost_month)}</span>
              {overview.data.booking_requests > 0 && (
                <Link to="/voice?tab=log" onClick={() => go('log')} className="inline-flex">
                  <Badge tone="emerald" dot>
                    {overview.data.booking_requests} booking {overview.data.booking_requests === 1 ? 'request' : 'requests'} waiting for you
                  </Badge>
                </Link>
              )}
            </p>
          </section>

          <div className="-mx-4 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0">
            <Segmented value={tab} onChange={go} label="Voice call sections" options={TABS.map((t) => ({ value: t.id, label: t.label }))} />
          </div>

          <div>
            {tab === 'start' && <StartCallsTab config={overview.data.config} onStarted={() => go('log')} />}
            {tab === 'log' && <CallLogTab />}
            {tab === 'scripts' && <ScriptsTab owner={owner} />}
            {tab === 'setup' && <PhoneSetupTab config={overview.data.config} whatsapp={whatsapp?.config} owner={owner} />}
          </div>
        </div>
      )}
    </div>
  )
}
