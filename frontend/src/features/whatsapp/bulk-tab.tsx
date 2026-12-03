import { ExternalLink, Send, SkipForward, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Field, NativeSelect } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { IS_DEMO, errorMessage } from '@/lib/api/client'
import type { MessageLanguage, WaBulkRecipient, WaConfig, WaKind, WaMode, WaSegment } from '@/lib/api/types'
import { formatDay, formatPhone, whatsappHref } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatReg, vehicleLabel } from '@/lib/vehicle'
import { useSettings } from '@/queries/admin'
import { useBulkSend, useSendWhatsApp, useWaBulkPreview, useWaTemplates } from '@/queries/whatsapp'
import { CategoryBadge, WA_SEGMENT_META, WaPreview, rupees } from './wa-meta'

const SEGMENTS: WaSegment[] = ['overdue', 'due_7', 'due_30', 'no_visit_12m']

export function BulkTab({ config }: { config: WaConfig }) {
  const settings = useSettings().data
  const templateData = useWaTemplates().data
  const templates = useMemo(
    () => (templateData ?? []).filter((t) => t.status === 'approved' && ['due_reminder', 'poster', 'link', 'followup'].includes(t.kind)),
    [templateData],
  )
  const [segment, setSegment] = useState<WaSegment>('overdue')
  const [templateKey, setTemplateKey] = useState('due_reminder')
  const [lang, setLang] = useState<MessageLanguage>(settings?.message_language ?? 'en')
  const [when, setWhen] = useState<'now' | 'tomorrow'>('now')
  const [mode, setMode] = useState<WaMode>(config.mode)
  const [queueOpen, setQueueOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const bulk = useBulkSend()

  useEffect(() => setMode(config.mode), [config.mode])
  useEffect(() => {
    if (templates.length && !templates.some((t) => t.key === templateKey)) setTemplateKey(templates[0]!.key)
  }, [templates, templateKey])

  const preview = useWaBulkPreview({ segment, template_key: templateKey, language: lang }, templates.length > 0)
  const data = preview.data
  const sendable = data?.sendable ?? 0
  const template = templates.find((t) => t.key === templateKey)

  const confirmSend = async () => {
    try {
      const result = await bulk.mutateAsync({ segment, template_key: templateKey, language: lang, when })
      toast.success(
        result.scheduled
          ? `Scheduled ${result.scheduled} messages for tomorrow 10 AM`
          : `Sent to ${result.created} customers${result.skipped ? ` (${result.skipped} skipped)` : ''}`,
      )
    } catch (err) {
      toast.error(errorMessage(err))
      throw err
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card>
        <CardHeader
          title="Send to a group"
          description="Pick a group, a template and how to send. People who opted out or were messaged recently are left out."
          action={
            config.connected ? (
              <Segmented
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'tap', label: 'Tap-to-send' },
                  { value: 'api', label: 'Automatic' },
                ]}
              />
            ) : (
              <Badge tone="blue">Tap-to-send</Badge>
            )
          }
        />
        <CardContent className="space-y-5">
          <Field label="Group">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SEGMENTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={segment === s}
                  onClick={() => setSegment(s)}
                  className={cn(
                    'rounded-xl border px-3 py-2.5 text-left transition-colors',
                    segment === s ? 'border-primary bg-primary-soft text-primary-soft-foreground' : 'border-border bg-surface hover:border-border-strong',
                  )}
                >
                  <span className="block text-[0.8125rem] font-semibold">{WA_SEGMENT_META[s].label}</span>
                  <span className="block text-[0.6875rem] text-muted-foreground">{WA_SEGMENT_META[s].hint}</span>
                </button>
              ))}
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Field label="Template" hint={template ? `${template.category === 'marketing' ? 'Marketing' : 'Utility'} message` : undefined}>
              <NativeSelect value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} aria-label="Template">
                {templates.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name} · {t.category}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Language">
              <Segmented
                value={lang}
                onChange={setLang}
                options={[
                  { value: 'en', label: 'English' },
                  { value: 'ml', label: 'മലയാളം' },
                ]}
              />
            </Field>
          </div>

          {mode === 'api' && (
            <Field label="When">
              <Segmented
                value={when}
                onChange={setWhen}
                options={[
                  { value: 'now', label: 'Now' },
                  { value: 'tomorrow', label: 'Tomorrow 10 AM' },
                ]}
              />
            </Field>
          )}

          <div className="rounded-2xl border border-border bg-surface-2 p-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <p className="flex items-center gap-2 text-sm">
                <Users className="size-4 text-primary" />
                <span className="text-xl font-semibold tabular-nums">{preview.isPending ? '…' : sendable}</span> customers will get this
              </p>
              {data && (
                <p className="text-xs text-muted-foreground">
                  {data.total_matching} in the group · {data.excluded.do_not_contact} asked not to be contacted · {data.excluded.recently_messaged} messaged in the last{' '}
                  {config.frequency_cap_days} days
                </p>
              )}
            </div>
            <p className="mt-2 text-sm">
              {mode === 'tap' ? (
                <>
                  Cost: <span className="font-semibold">free</span>
                  {data && data.cost > 0 && <span className="text-muted-foreground"> (automatic would cost about {rupees(data.cost)})</span>}
                </>
              ) : (
                <>
                  Estimated cost: <span className="font-semibold">{rupees(data?.cost ?? 0)}</span>
                  <span className="text-muted-foreground"> at {rupees(data?.per_message ?? 0)} each</span>
                </>
              )}
            </p>
            {mode === 'api' && sendable > config.daily_limit && (
              <p className="mt-2 text-xs font-medium text-rose-700">Over your daily limit of {config.daily_limit}. Send this group in smaller parts.</p>
            )}
          </div>

          <div className="flex justify-end">
            {mode === 'tap' ? (
              <Button onClick={() => setQueueOpen(true)} disabled={sendable === 0}>
                <ExternalLink /> Start sending queue ({Math.min(sendable, 100)})
              </Button>
            ) : (
              <Button onClick={() => setConfirmOpen(true)} disabled={sendable === 0 || sendable > config.daily_limit}>
                <Send /> {when === 'now' ? 'Send' : 'Schedule'} to {sendable} customers
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {data?.recipients[0] && template && (
          <WaPreview
            title={data.recipients[0].customer.name}
            subtitle="First in the group"
            text={data.recipients[0].text}
            lang={lang}
            poster={template.has_image ? template.image_title : null}
            footer={<CategoryBadge category={template.category} />}
          />
        )}
        <Card>
          <CardHeader title="Who is in this group" description={data ? `${sendable} will be messaged` : undefined} />
          <CardContent className="pt-3">
            {data && data.recipients.length === 0 ? (
              <p className="text-sm text-muted-foreground">No one to message in this group right now.</p>
            ) : (
              <ul className="divide-y divide-border">
                {(data?.recipients ?? []).slice(0, 8).map((r) => (
                  <li key={r.customer.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.customer.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {r.vehicle ? `${vehicleLabel(r.vehicle)} · ${formatReg(r.vehicle.registration_number)}` : formatPhone(r.customer.phone)}
                      </span>
                    </span>
                    {r.due_date && <span className="shrink-0 text-xs text-muted-foreground">{formatDay(r.due_date)}</span>}
                  </li>
                ))}
              </ul>
            )}
            {sendable > 8 && <p className="pt-2 text-xs text-muted-foreground">and {sendable - 8} more</p>}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`${when === 'now' ? 'Send' : 'Schedule'} to ${sendable} customers?`}
        description={`“${template?.name ?? ''}” will go out by WhatsApp for about ${rupees(data?.cost ?? 0)}.`}
        confirmLabel={when === 'now' ? 'Send now' : 'Schedule for tomorrow 10 AM'}
        onConfirm={confirmSend}
      />
      <TapQueue open={queueOpen} onOpenChange={setQueueOpen} recipients={data?.recipients ?? []} templateKey={templateKey} kind={template?.kind ?? 'due_reminder'} lang={lang} poster={template?.has_image ? template.image_title : null} />
    </div>
  )
}

/** Walks through a group one customer at a time: open WhatsApp, press send, next. */
function TapQueue({
  open,
  onOpenChange,
  recipients,
  templateKey,
  kind,
  lang,
  poster,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  recipients: WaBulkRecipient[]
  templateKey: string
  kind: WaKind
  lang: MessageLanguage
  poster: string | null
}) {
  const send = useSendWhatsApp()
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState(0)

  useEffect(() => {
    if (open) {
      setIndex(0)
      setDone(0)
    }
  }, [open])

  const current = recipients[index]
  const finished = open && index >= recipients.length

  const openAndNext = async () => {
    if (!current) return
    try {
      const { message, warnings } = await send.mutateAsync({
        customer_id: current.customer.id,
        vehicle_id: current.vehicle?.id ?? null,
        cycle_id: current.cycle_id,
        kind,
        template_key: templateKey,
        language: lang,
        text: current.text,
        mode: 'tap',
      })
      warnings.forEach((w) => toast.warning(w))
      if (!IS_DEMO) window.open(whatsappHref(message.phone, message.text), '_blank', 'noopener')
      setDone((n) => n + 1)
      setIndex((i) => i + 1)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader
          title={finished ? 'Queue finished' : `Customer ${index + 1} of ${recipients.length}`}
          description={IS_DEMO ? 'Demo mode: WhatsApp is not really opened. Each step is logged in History.' : 'Open WhatsApp, press send there, then come back for the next one.'}
        />
        <DialogBody>
          {finished ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{done} opened in WhatsApp. They are listed in History.</p>
          ) : current ? (
            <WaPreview title={current.customer.name} subtitle={formatPhone(current.customer.phone)} text={current.text} lang={lang} poster={poster} />
          ) : null}
        </DialogBody>
        <DialogFooter>
          {finished ? (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setIndex((i) => i + 1)}>
                <SkipForward /> Skip
              </Button>
              <Button onClick={openAndNext} loading={send.isPending}>
                <ExternalLink /> Open WhatsApp and next
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
