import { MessageCircleMore } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { formatWhen } from '@/lib/format'
import { useWaMessages } from '@/queries/whatsapp'
import { StatusBadge, WA_KIND_META, WA_TAG_META } from './wa-meta'
import { Badge } from '@/components/ui/badge'

/** The last few WhatsApp messages sent to one customer, on their page. */
export function CustomerWhatsApp({ customerId }: { customerId: number }) {
  const query = useWaMessages('all', '', customerId)
  const items = (query.data?.pages.flatMap((p) => p.results) ?? []).slice(0, 4)
  if (query.isPending || items.length === 0) return null

  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold tracking-tight">
          <MessageCircleMore className="size-4 text-emerald-600" /> WhatsApp
        </h2>
        <Link to="/whatsapp?tab=history" className="text-sm font-medium text-primary hover:underline">
          All messages
        </Link>
      </div>
      <Card>
        <ul className="divide-y divide-border">
          {items.map((m) => (
            <li key={m.id} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">{WA_KIND_META[m.kind].label}</span>
                <span className="flex items-center gap-2">
                  {m.reply?.tag && <Badge tone={WA_TAG_META[m.reply.tag].tone}>{WA_TAG_META[m.reply.tag].label}</Badge>}
                  <StatusBadge status={m.status} />
                </span>
              </div>
              <p className="line-clamp-2 text-[0.8125rem] text-muted-foreground">{m.text}</p>
              {m.reply && <p className="text-[0.8125rem]">“{m.reply.text}”</p>}
              <p className="text-xs text-subtle">
                {formatWhen(m.sent_at)} · {m.mode === 'tap' ? 'Tap-to-send' : 'Automatic'}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
