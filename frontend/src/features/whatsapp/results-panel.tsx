import { MessageCircleMore } from 'lucide-react'
import { Link } from 'react-router'
import { Panel } from '@/features/reports/report-parts'
import { formatNumber } from '@/lib/format'
import { percent } from '@/lib/utils'
import { useWaOverview } from '@/queries/whatsapp'
import { rupees } from './wa-meta'

/** WhatsApp results for the month shown in Reports: sent, delivered, read, replied, came in. */
export function WhatsAppResultsPanel({ month }: { month: string }) {
  const overview = useWaOverview(month)
  const o = overview.data
  const rows = o
    ? [
        { label: 'Sent automatically', value: o.counters.sent, of: o.counters.sent },
        { label: 'Delivered', value: o.counters.delivered, of: o.counters.sent },
        { label: 'Read', value: o.counters.read, of: o.counters.sent },
        { label: 'Replied', value: o.counters.replies, of: o.counters.sent },
        { label: 'Came in for service', value: o.returned, of: o.counters.sent + o.counters.opened },
      ]
    : []

  return (
    <Panel
      title="WhatsApp results"
      description="From message to visit, for messages sent this month"
      action={
        <Link to="/whatsapp?tab=history" className="text-sm font-medium text-primary hover:underline">
          Open WhatsApp
        </Link>
      }
    >
      {!o ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : o.counters.sent + o.counters.opened === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MessageCircleMore className="size-4" /> No WhatsApp messages this month.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.label}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span>{r.label}</span>
                  <span className="tabular-nums">
                    <span className="font-semibold">{formatNumber(r.value)}</span>
                    {r.of > 0 && <span className="text-muted-foreground"> · {percent(r.value, r.of)}%</span>}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-[#25D366]" style={{ width: `${r.of > 0 ? Math.min(100, percent(r.value, r.of)) : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <dl className="space-y-3 text-sm">
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-xs text-muted-foreground">Tap-to-send (free)</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">{formatNumber(o.counters.opened)} opened</dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-xs text-muted-foreground">Message cost</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">{rupees(o.cost_month)}</dd>
            </div>
            {o.counters.failed > 0 && (
              <div className="rounded-xl bg-rose-50 p-3 text-rose-800">
                <dt className="text-xs">Not delivered</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{o.counters.failed}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </Panel>
  )
}
