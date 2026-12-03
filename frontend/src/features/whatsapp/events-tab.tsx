import { CalendarClock, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Field, Input, NativeSelect } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { errorMessage } from '@/lib/api/client'
import type { WaConfig, WaEventRule, WaTemplate } from '@/lib/api/types'
import { useUpdateEvent, useUpdateWaConfig, useWaEvents, useWaTemplates } from '@/queries/whatsapp'
import { WA_EVENT_UNIT } from './wa-meta'

function EventRow({ rule, templates, owner }: { rule: WaEventRule; templates: WaTemplate[]; owner: boolean }) {
  const update = useUpdateEvent()
  const [days, setDays] = useState(String(rule.days))
  useEffect(() => setDays(String(rule.days)), [rule.days])

  const patch = (payload: { enabled?: boolean; days?: number; template_key?: string | null }) =>
    update.mutate({ key: rule.key, payload }, { onError: (err) => toast.error(errorMessage(err)) })

  const sendsMessage = rule.key !== 'no_reply_call_task'
  const usable = templates.filter((t) => t.status === 'approved')

  return (
    <li className="grid gap-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold">{rule.title}</h4>
          {rule.enabled && (
            <Badge tone={rule.upcoming > 0 ? 'primary' : 'neutral'}>
              {rule.upcoming} {rule.upcoming === 1 ? 'customer' : 'customers'} right now
            </Badge>
          )}
        </div>
        <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{rule.description}</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="After" className="w-36">
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                max={60}
                value={days}
                disabled={!owner}
                onChange={(e) => setDays(e.target.value)}
                onBlur={() => Number(days) !== rule.days && patch({ days: Number(days) })}
                className="h-9 w-20"
                aria-label={`${rule.title}: days`}
              />
              <span className="text-xs text-muted-foreground">days</span>
            </div>
          </Field>
          <p className="pb-2.5 text-xs text-muted-foreground">{WA_EVENT_UNIT[rule.key]}</p>
          {sendsMessage && (
            <Field label="Template" className="min-w-52 flex-1">
              <NativeSelect
                value={rule.template_key ?? ''}
                disabled={!owner}
                onChange={(e) => patch({ template_key: e.target.value })}
                className="h-9"
                aria-label={`${rule.title}: template`}
              >
                {usable.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name} · {t.category}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
        </div>
      </div>
      <Switch checked={rule.enabled} disabled={!owner || update.isPending} onCheckedChange={(enabled) => patch({ enabled })} aria-label={`${rule.title} on or off`} />
    </li>
  )
}

function SafetyRules({ config, owner }: { config: WaConfig; owner: boolean }) {
  const update = useUpdateWaConfig()
  const [start, setStart] = useState(config.quiet_start)
  const [end, setEnd] = useState(config.quiet_end)
  useEffect(() => {
    setStart(config.quiet_start)
    setEnd(config.quiet_end)
  }, [config.quiet_start, config.quiet_end])

  const patch = (payload: Partial<WaConfig>) =>
    update.mutate(payload, { onError: (err) => toast.error(errorMessage(err)) })

  return (
    <Card>
      <CardHeader icon={<ShieldCheck className="mt-0.5 size-5 text-primary" />} title="Safety rules" description="These protect your number and your customers' trust." />
      <CardContent className="grid gap-5 sm:grid-cols-3">
        <Field label="Quiet hours start" hint="No messages after this time.">
          <Input type="time" value={start} disabled={!owner} onChange={(e) => setStart(e.target.value)} onBlur={() => start !== config.quiet_start && patch({ quiet_start: start })} />
        </Field>
        <Field label="Quiet hours end" hint="Messages resume at this time.">
          <Input type="time" value={end} disabled={!owner} onChange={(e) => setEnd(e.target.value)} onBlur={() => end !== config.quiet_end && patch({ quiet_end: end })} />
        </Field>
        <Field label="One reminder per customer every" hint="Stops repeat messages.">
          <NativeSelect value={config.frequency_cap_days} disabled={!owner} onChange={(e) => patch({ frequency_cap_days: Number(e.target.value) })}>
            {[3, 7, 14, 30].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </NativeSelect>
        </Field>
        <ul className="space-y-1.5 text-[0.8125rem] text-muted-foreground sm:col-span-3">
          <li>• Only existing customers are messaged. Anyone who replies STOP is added to “do not contact” right away.</li>
          <li>• “Do not contact” customers are never sent a message, by a rule or by hand.</li>
          <li>• Day-to-day, messages sent during quiet hours show a warning.</li>
        </ul>
      </CardContent>
    </Card>
  )
}

export function EventsTab({ config, owner }: { config: WaConfig; owner: boolean }) {
  const events = useWaEvents()
  const templateData = useWaTemplates().data
  const templates = useMemo(() => templateData ?? [], [templateData])

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          icon={<CalendarClock className="mt-0.5 size-5 text-primary" />}
          title="Event messages"
          description={
            config.mode === 'api' && config.connected
              ? 'These rules send messages automatically at the right moment.'
              : 'In tap-to-send mode the rules put customers on your Today list; staff tap WhatsApp to send.'
          }
        />
        <CardContent>
          {events.isError ? (
            <ErrorState error={events.error} onRetry={() => events.refetch()} />
          ) : events.isPending ? (
            <Skeleton className="h-64 rounded-2xl" />
          ) : events.data.length === 0 ? (
            <EmptyState icon={<CalendarClock />} title="No rules" description="Rules will appear here." />
          ) : (
            <ul className="divide-y divide-border">
              {events.data.map((rule) => (
                <EventRow key={rule.key} rule={rule} templates={templates} owner={owner} />
              ))}
            </ul>
          )}
          {!owner && <p className="pt-3 text-xs text-muted-foreground">Only the owner can change these rules.</p>}
        </CardContent>
      </Card>
      <SafetyRules config={config} owner={owner} />
    </div>
  )
}
