import { ExternalLink, History, RotateCcw, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { IS_DEMO, errorMessage } from '@/lib/api/client'
import type { WaMessage } from '@/lib/api/types'
import { formatPhone, formatWhen, whatsappHref } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatReg, vehicleLabel } from '@/lib/vehicle'
import { useSendWhatsApp, useWaMessages } from '@/queries/whatsapp'
import { CategoryBadge, StatusBadge, WA_KIND_META, WA_TAG_META, rupees } from './wa-meta'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'opened', label: 'Opened' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'read', label: 'Read' },
  { value: 'failed', label: 'Failed' },
  { value: 'replied', label: 'Replied' },
]

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function Row({ m }: { m: WaMessage }) {
  const [open, setOpen] = useState(false)
  const send = useSendWhatsApp()
  const who = m.customer?.name ?? formatPhone(m.phone)

  const retry = () =>
    send.mutate(
      {
        customer_id: m.customer?.id ?? null,
        phone: m.customer ? undefined : m.phone,
        vehicle_id: m.vehicle?.id ?? null,
        kind: m.kind,
        template_key: m.template_key,
        language: m.language,
        text: m.text,
        mode: m.mode,
        free_form: !m.template_key,
      },
      {
        onSuccess: () => toast.success('Sent again'),
        onError: (err) => toast.error(errorMessage(err)),
      },
    )

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="grid w-full gap-x-4 gap-y-1.5 px-4 py-3 text-left transition-colors hover:bg-muted/40 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_5.5rem] sm:items-center"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{who}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {m.vehicle ? `${vehicleLabel(m.vehicle)} · ${formatReg(m.vehicle.registration_number)}` : formatPhone(m.phone)}
          </span>
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[0.8125rem]">{m.template_name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral">{m.mode === 'tap' ? 'Tap-to-send' : 'Automatic'}</Badge>
            <CategoryBadge category={m.category} />
            {m.reply?.tag && <Badge tone={WA_TAG_META[m.reply.tag].tone}>{WA_TAG_META[m.reply.tag].label}</Badge>}
          </span>
        </span>
        <span className="flex flex-col items-start gap-1 sm:items-end">
          <StatusBadge status={m.status} />
          {m.status === 'failed' && <span className="max-w-56 text-xs text-rose-700 sm:text-right">{m.failure_reason}</span>}
        </span>
        <span className="text-xs text-muted-foreground sm:text-right">
          <span className="block tabular-nums">{m.mode === 'tap' ? 'Free' : rupees(m.cost)}</span>
          <span className="block">{formatWhen(m.sent_at)}</span>
        </span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-border bg-surface-2/60 px-4 py-3.5">
          <div className="max-w-xl whitespace-pre-wrap rounded-xl rounded-tl-sm bg-[#d9fdd3] px-3 py-2 text-[0.8125rem] leading-relaxed text-[#111b21]" lang={m.language}>
            {m.text}
          </div>
          {m.reply && (
            <div className="max-w-md whitespace-pre-wrap rounded-xl rounded-tr-sm border border-border bg-surface px-3 py-2 text-[0.8125rem]">
              <span className="mb-0.5 block text-[0.6875rem] font-medium text-muted-foreground">Reply · {formatWhen(m.reply.at)}</span>
              {m.reply.text}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {m.status === 'failed' && m.mode === 'api' && (
              <Button size="xs" variant="secondary" onClick={retry} loading={send.isPending}>
                <RotateCcw /> Try again
              </Button>
            )}
            {m.mode === 'tap' && (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => (IS_DEMO ? toast('Demo mode: WhatsApp is not really opened.') : window.open(whatsappHref(m.phone, m.text), '_blank', 'noopener'))}
              >
                <ExternalLink /> Open again
              </Button>
            )}
            {m.customer && (
              <Button size="xs" variant="ghost" asChild>
                <Link to={`/customers/${m.customer.id}`}>Open customer</Link>
              </Button>
            )}
            <span className="ml-auto text-xs text-muted-foreground">
              {WA_KIND_META[m.kind].label} · sent by {m.user_name}
            </span>
          </div>
        </div>
      )}
    </li>
  )
}

export function HistoryTab() {
  const [status, setStatus] = useState<string>('all')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search)
  const query = useWaMessages(status, debounced)
  const items = query.data?.pages.flatMap((p) => p.results) ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full overflow-x-auto scrollbar-none">
          <Segmented size="sm" value={status} onChange={setStatus} options={FILTERS} />
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or text" className="h-10 pl-10" aria-label="Search messages" />
        </div>
      </div>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : items.length === 0 ? (
        <EmptyState icon={<History />} title="No messages here" description="Messages you send, and customer replies, will be listed here." />
      ) : (
        <Card className={cn('overflow-hidden', query.isPlaceholderData && 'opacity-70 transition-opacity')}>
          <ul className="divide-y divide-border">
            {items.map((m) => (
              <Row key={m.id} m={m} />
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
