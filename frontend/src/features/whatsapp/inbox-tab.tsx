import { ArrowLeft, Inbox, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { NativeSelect, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ContactButtons } from '@/features/actions/contact-buttons'
import { IS_DEMO, errorMessage } from '@/lib/api/client'
import type { WaConfig, WaThread } from '@/lib/api/types'
import { formatAgo, formatPhone, formatTime, whatsappHref } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatReg, vehicleLabel } from '@/lib/vehicle'
import { renderTemplate } from '@/lib/whatsapp'
import { useSettings } from '@/queries/admin'
import { useMarkThreadRead, useSendWhatsApp, useWaTemplates, useWaThread, useWaThreads } from '@/queries/whatsapp'
import { StatusBadge, WA_TAG_META } from './wa-meta'

const QUICK = ['Yes, it is booked. See you then.', 'Please call us and we will fix a time.', 'Thank you for letting us know.']

function ThreadItem({ t, active, onClick }: { t: WaThread; active: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'true' : undefined}
        className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50', active && 'bg-primary-soft/60')}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className={cn('truncate text-sm', t.unread ? 'font-semibold' : 'font-medium')}>{t.customer.name}</span>
            <span className="shrink-0 text-[0.6875rem] text-muted-foreground">{formatAgo(t.last_at)}</span>
          </span>
          <span className="mt-0.5 block truncate text-[0.8125rem] text-muted-foreground">{t.last_text}</span>
          <span className="mt-1.5 flex items-center gap-1.5">
            {t.tag && <Badge tone={WA_TAG_META[t.tag].tone}>{WA_TAG_META[t.tag].label}</Badge>}
            {t.window_open && <Badge tone="emerald" dot>Window open</Badge>}
          </span>
        </span>
        {t.unread > 0 && (
          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-rose-500 text-[0.6875rem] font-bold text-white">{t.unread}</span>
        )}
      </button>
    </li>
  )
}

function ThreadView({ customerId, config, onBack }: { customerId: number; config: WaConfig; onBack: () => void }) {
  const thread = useWaThread(customerId)
  const markRead = useMarkThreadRead()
  const send = useSendWhatsApp()
  const settings = useSettings().data
  const templateData = useWaTemplates().data
  const templates = useMemo(() => (templateData ?? []).filter((t) => t.status === 'approved' && (t.kind === 'followup' || t.kind === 'link')), [templateData])
  const [text, setText] = useState('')
  const [templateKey, setTemplateKey] = useState('')

  const unread = thread.data?.unread ?? 0
  useEffect(() => {
    if (unread > 0) markRead.mutate(customerId)
  }, [customerId, unread]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!templateKey && templates[0]) setTemplateKey(templates[0].key)
  }, [templates, templateKey])

  if (thread.isError) return <ErrorState error={thread.error} onRetry={() => thread.refetch()} />
  if (thread.isPending) return <Skeleton className="h-96 rounded-2xl" />
  const t = thread.data

  const api = config.connected && config.mode === 'api'
  const freeOk = !api || t.window_open
  const template = templates.find((x) => x.key === templateKey)

  const submit = (payload: { text: string; templateKey: string | null }) =>
    send.mutate(
      {
        customer_id: t.customer.id,
        vehicle_id: t.vehicle?.id ?? null,
        kind: payload.templateKey ? 'followup' : 'message',
        template_key: payload.templateKey,
        language: 'en',
        text: payload.text,
        mode: api ? 'api' : 'tap',
        free_form: !payload.templateKey,
      },
      {
        onSuccess: ({ message, warnings }) => {
          warnings.forEach((w) => toast.warning(w))
          if (!api) {
            if (IS_DEMO) toast.success('Logged: opened in WhatsApp', { description: 'Demo mode: nothing is really sent.' })
            else window.open(whatsappHref(message.phone, message.text), '_blank', 'noopener')
          } else toast.success('Reply sent')
          setText('')
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    )

  return (
    <Card className="flex min-h-[28rem] flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onBack} aria-label="Back to conversations">
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <Link to={`/customers/${t.customer.id}`} className="block truncate text-[0.9375rem] font-semibold hover:text-primary">
            {t.customer.name}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {formatPhone(t.customer.phone)}
            {t.vehicle ? ` · ${vehicleLabel(t.vehicle)} · ${formatReg(t.vehicle.registration_number)}` : ''}
          </p>
        </div>
        {api && <Badge tone={t.window_open ? 'emerald' : 'neutral'} dot>{t.window_open ? '24-hour window open' : 'Window closed'}</Badge>}
        <ContactButtons target={{ customer: t.customer, vehicle: t.vehicle }} />
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto bg-[#efeae2] p-4">
        {t.events.map((e) => (
          <div key={e.id} className={cn('flex', e.direction === 'out' ? 'justify-end' : 'justify-start')}>
            <div
              className={cn(
                'max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-[0.8125rem] leading-relaxed text-[#111b21] shadow-sm',
                e.direction === 'out' ? 'rounded-tr-sm bg-[#d9fdd3]' : 'rounded-tl-sm bg-white',
              )}
            >
              {e.direction === 'in' && e.tag && (
                <Badge tone={WA_TAG_META[e.tag].tone} className="mb-1">{WA_TAG_META[e.tag].label}</Badge>
              )}
              <p>{e.text}</p>
              <span className="mt-1 flex items-center justify-end gap-2 text-[0.625rem] text-[#667781]">
                {e.template_name && <span>{e.template_name}</span>}
                {formatTime(e.at)}
                {e.status && <StatusBadge status={e.status} />}
              </span>
            </div>
          </div>
        ))}
      </div>

      <footer className="space-y-3 border-t border-border bg-surface p-4">
        {t.tag === 'stop' && (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">This customer replied STOP. They are now on “do not contact”.</p>
        )}
        {freeOk ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {QUICK.map((q) => (
                <button key={q} type="button" onClick={() => setText(q)} className="rounded-full border border-border bg-surface-2 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary">
                  {q}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} placeholder="Type a reply" className="min-h-0" aria-label="Reply" />
              <Button onClick={() => submit({ text, templateKey: null })} disabled={!text.trim() || t.customer.do_not_contact} loading={send.isPending}>
                <Send /> {api ? 'Send' : 'Open'}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              The 24-hour window is closed, so only an approved template can be sent. This customer needs to reply to open it again.
            </p>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <NativeSelect value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} aria-label="Template">
                  {templates.map((x) => (
                    <option key={x.key} value={x.key}>{x.name}</option>
                  ))}
                </NativeSelect>
              </div>
              <Button
                variant="secondary"
                disabled={!template || t.customer.do_not_contact}
                loading={send.isPending}
                onClick={() =>
                  template &&
                  submit({
                    templateKey: template.key,
                    text: renderTemplate(template.text_en, {
                      customerName: t.customer.name,
                      vehicle: t.vehicle,
                      dueDate: null,
                      garageName: settings?.name ?? 'our garage',
                      garagePhone: formatPhone(settings?.phone ?? ''),
                    }),
                  })
                }
              >
                <Send /> Send template
              </Button>
            </div>
          </>
        )}
      </footer>
    </Card>
  )
}

export function InboxTab({ config }: { config: WaConfig }) {
  const threads = useWaThreads()
  const [selected, setSelected] = useState<number | null>(null)

  if (threads.isError) return <ErrorState error={threads.error} onRetry={() => threads.refetch()} />
  if (threads.isPending) return <Skeleton className="h-96 rounded-2xl" />
  if (threads.data.length === 0) {
    return <EmptyState icon={<Inbox />} title="No replies yet" description="When a customer replies to a message, the conversation shows up here." />
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <Card className={cn('overflow-hidden', selected && 'hidden lg:block')}>
        <ul className="divide-y divide-border">
          {threads.data.map((t) => (
            <ThreadItem key={t.customer.id} t={t} active={selected === t.customer.id} onClick={() => setSelected(t.customer.id)} />
          ))}
        </ul>
      </Card>
      <div className={cn(!selected && 'hidden lg:block')}>
        {selected ? (
          <ThreadView key={selected} customerId={selected} config={config} onBack={() => setSelected(null)} />
        ) : (
          <EmptyState icon={<Inbox />} title="Pick a conversation" description="Replies from customers appear on the left." />
        )}
      </div>
    </div>
  )
}
