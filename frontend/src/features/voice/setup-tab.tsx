import { CircleCheck, PlugZap, Unplug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Input, NativeSelect } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { rupees } from '@/features/whatsapp/wa-meta'
import { errorMessage } from '@/lib/api/client'
import type { VoiceChecklistKey, VoiceConfig, WaConfig } from '@/lib/api/types'
import { formatPhone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useUpdateVoiceConfig } from '@/queries/voice'

const CHECKLIST: { key: VoiceChecklistKey; title: string; hint: string }[] = [
  { key: 'kyc', title: 'Business checked by the phone provider (KYC)', hint: 'Needs your business documents. It can take a few days, so start early.' },
  { key: 'number', title: 'A calling number', hint: 'A rented business number, so customers see one number every time.' },
  { key: 'scripts', title: 'Scripts written and checked', hint: 'Say who is calling, then press 1 to book and 9 to stop.' },
  { key: 'test_call', title: 'Test call to your own phone', hint: 'Listen to the voice and try both keys before calling customers.' },
]

export function PhoneSetupTab({ config, whatsapp, owner }: { config: VoiceConfig; whatsapp: WaConfig | undefined; owner: boolean }) {
  const update = useUpdateVoiceConfig()
  const [provider, setProvider] = useState(config.provider_name)
  const [number, setNumber] = useState(config.caller_number)
  const [start, setStart] = useState(config.calling_start)
  const [end, setEnd] = useState(config.calling_end)
  const [parallel, setParallel] = useState(String(config.concurrent_calls))
  const [perMinute, setPerMinute] = useState(String(config.rate_per_minute))
  const [unanswered, setUnanswered] = useState(String(config.rate_unanswered))

  useEffect(() => {
    setProvider(config.provider_name)
    setNumber(config.caller_number)
    setStart(config.calling_start)
    setEnd(config.calling_end)
    setParallel(String(config.concurrent_calls))
    setPerMinute(String(config.rate_per_minute))
    setUnanswered(String(config.rate_unanswered))
  }, [config])

  const patch = (payload: Partial<VoiceConfig>, success?: string) =>
    update.mutate(payload, { onSuccess: () => success && toast.success(success), onError: (err) => toast.error(errorMessage(err)) })

  const ready = CHECKLIST.filter((c) => config.checklist[c.key]).length
  const waLive = !!whatsapp?.connected && whatsapp.mode === 'api'

  // What 500 calls would cost, at a 55% answer rate.
  const answered = Math.round(500 * 0.55)
  const unans = 500 - answered
  const callsCost = answered * config.rate_per_minute + unans * config.rate_unanswered
  const fallbackCost = config.whatsapp_fallback && waLive ? unans * (whatsapp?.rate_utility ?? 0) : 0

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Phone line"
          description="The line the calls go out from. In demo mode no real call is placed."
          action={
            config.connected ? (
              <Button variant="destructive-soft" size="sm" disabled={!owner} loading={update.isPending} onClick={() => patch({ connected: false }, 'Disconnected. No calls will go out.')}>
                <Unplug /> Disconnect
              </Button>
            ) : (
              <Button size="sm" disabled={!owner || ready < CHECKLIST.length} loading={update.isPending} onClick={() => patch({ connected: true }, 'Connected. You can start calls.')}>
                <PlugZap /> Connect (demo)
              </Button>
            )
          }
        />
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Phone provider">
              <Input
                value={provider}
                disabled={!owner}
                onChange={(e) => setProvider(e.target.value)}
                onBlur={() => provider !== config.provider_name && patch({ provider_name: provider })}
                maxLength={40}
                placeholder="For example: Exotel"
              />
            </Field>
            <Field label="Calling number" hint={formatPhone(config.caller_number)}>
              <Input
                value={number}
                disabled={!owner}
                inputMode="tel"
                onChange={(e) => setNumber(e.target.value)}
                onBlur={() => number !== config.caller_number && patch({ caller_number: number })}
              />
            </Field>
            <div>
              <p className="mb-1.5 text-[0.8125rem] font-medium">Status</p>
              {config.connected ? <Badge tone="emerald" dot>Connected</Badge> : <Badge tone="neutral" dot>Not connected</Badge>}
            </div>
          </div>
          <ul className="divide-y divide-border">
            {CHECKLIST.map((item) => (
              <li key={item.key} className="flex items-start justify-between gap-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <CircleCheck className={cn('mt-0.5 size-5 shrink-0', config.checklist[item.key] ? 'text-emerald-600' : 'text-subtle')} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{item.title}</p>
                    <p className="text-[0.8125rem] text-muted-foreground">{item.hint}</p>
                  </div>
                </div>
                <Switch
                  checked={config.checklist[item.key]}
                  disabled={!owner || (config.connected && config.checklist[item.key])}
                  onCheckedChange={(checked) => patch({ checklist: { ...config.checklist, [item.key]: checked } })}
                  aria-label={item.title}
                />
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{ready} of {CHECKLIST.length} ready. Calling needs all of them.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Calling rules" description="These protect your number and your customers’ trust." />
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Calls start at">
              <Input type="time" value={start} disabled={!owner} onChange={(e) => setStart(e.target.value)} onBlur={() => start !== config.calling_start && patch({ calling_start: start })} />
            </Field>
            <Field label="Calls stop at">
              <Input type="time" value={end} disabled={!owner} onChange={(e) => setEnd(e.target.value)} onBlur={() => end !== config.calling_end && patch({ calling_end: end })} />
            </Field>
            <Field label="Calls at the same time" hint="What your line allows.">
              <Input
                type="number"
                min={1}
                max={20}
                value={parallel}
                disabled={!owner}
                onChange={(e) => setParallel(e.target.value)}
                onBlur={() => Number(parallel) !== config.concurrent_calls && patch({ concurrent_calls: Number(parallel) })}
              />
            </Field>
            <Field label="If nobody answers">
              <NativeSelect value={config.max_retries} disabled={!owner} onChange={(e) => patch({ max_retries: Number(e.target.value) })}>
                <option value={0}>Do not try again</option>
                <option value={1}>Try once more later</option>
              </NativeSelect>
            </Field>
          </div>
          <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-surface-2 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Refuse calls outside these hours</p>
              <p className="text-[0.8125rem] text-muted-foreground">Reminder calls should only go out in the daytime. Turn this off only to try the demo at night.</p>
            </div>
            <Switch checked={config.enforce_hours} disabled={!owner} onCheckedChange={(enforce_hours) => patch({ enforce_hours })} aria-label="Refuse calls outside calling hours" />
          </div>
          <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-surface-2 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Send a WhatsApp message if nobody answers</p>
              <p className="text-[0.8125rem] text-muted-foreground">
                “We tried to call you” goes out after the last try.{' '}
                {waLive ? 'WhatsApp automatic sending is on.' : 'It needs WhatsApp automatic sending, which is off, so no fallback will be sent.'}
              </p>
            </div>
            <Switch checked={config.whatsapp_fallback} disabled={!owner} onCheckedChange={(whatsapp_fallback) => patch({ whatsapp_fallback })} aria-label="WhatsApp fallback" />
          </div>
          <ul className="space-y-1.5 text-[0.8125rem] text-muted-foreground">
            <li>• Only existing customers are called. Anyone who presses 9 is added to “do not contact” straight away.</li>
            <li>• A customer called in the last {whatsapp?.frequency_cap_days ?? 7} days is left out of the next group.</li>
          </ul>
          {!owner && <p className="text-xs text-muted-foreground">Only the owner can change the phone setup.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Call prices" description="Used for the cost estimates. Confirm current rates with your phone provider." />
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Answered call, per started minute (₹)">
              <Input
                type="number"
                step="0.01"
                min={0}
                value={perMinute}
                disabled={!owner}
                onChange={(e) => setPerMinute(e.target.value)}
                onBlur={() => Number(perMinute) !== config.rate_per_minute && patch({ rate_per_minute: Number(perMinute) })}
              />
            </Field>
            <Field label="Unanswered attempt (₹)">
              <Input
                type="number"
                step="0.01"
                min={0}
                value={unanswered}
                disabled={!owner}
                onChange={(e) => setUnanswered(e.target.value)}
                onBlur={() => Number(unanswered) !== config.rate_unanswered && patch({ rate_unanswered: Number(unanswered) })}
              />
            </Field>
          </div>
          <dl className="grid gap-3 rounded-xl bg-surface-2 p-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">500 calls, about 55% answered</dt>
              <dd className="font-semibold tabular-nums">{rupees(callsCost)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">WhatsApp for the rest</dt>
              <dd className="font-semibold tabular-nums">{rupees(fallbackCost)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Per call attempt</dt>
              <dd className="font-semibold tabular-nums">{rupees((callsCost + fallbackCost) / 500)}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted-foreground">
            Phone providers usually sell prepaid plans with a number rental, not a simple monthly price. Buy the smallest plan when you are ready to call real customers.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
