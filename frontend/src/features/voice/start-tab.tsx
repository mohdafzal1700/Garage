import { AlertTriangle, Phone, Users, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, NativeSelect } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { errorMessage } from '@/lib/api/client'
import type { MessageLanguage, VoiceConfig, WaSegment } from '@/lib/api/types'
import { formatDay, formatPhone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatReg, vehicleLabel } from '@/lib/vehicle'
import { WA_SEGMENT_META, WaPreview, rupees } from '@/features/whatsapp/wa-meta'
import { useStartCampaign, useVoicePreview, useVoiceScripts } from '@/queries/voice'
import { canSpeak, formatSeconds, speak, withinCallingHours } from './voice-meta'

const SEGMENTS: WaSegment[] = ['overdue', 'due_7', 'due_30', 'no_visit_12m']

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[0.8125rem] text-amber-900">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

export function StartCallsTab({ config, onStarted }: { config: VoiceConfig; onStarted: () => void }) {
  const scriptsQuery = useVoiceScripts()
  const scripts = scriptsQuery.data ?? []
  const [segment, setSegment] = useState<WaSegment>('due_30')
  const [scriptKey, setScriptKey] = useState('service_due')
  const [lang, setLang] = useState<MessageLanguage>('en')
  const [when, setWhen] = useState<'now' | 'tomorrow'>('now')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const start = useStartCampaign()

  useEffect(() => {
    if (scripts.length && !scripts.some((s) => s.key === scriptKey)) setScriptKey(scripts[0]!.key)
  }, [scripts, scriptKey])

  const preview = useVoicePreview({ segment, script_key: scriptKey, language: lang }, scripts.length > 0)
  const data = preview.data
  const sendable = data?.sendable ?? 0
  const first = data?.recipients[0]
  const hoursOk = withinCallingHours(config)
  const ready = config.connected
  const blockedByHours = when === 'now' && !hoursOk

  const confirm = async () => {
    try {
      const result = await start.mutateAsync({ segment, script_key: scriptKey, language: lang, when })
      toast.success(
        result.scheduled ? `Scheduled ${result.scheduled} calls for tomorrow 10 AM` : `Started ${result.calls} calls${result.skipped ? ` (${result.skipped} left out)` : ''}`,
      )
      onStarted()
    } catch (err) {
      toast.error(errorMessage(err))
      throw err
    }
  }

  const listen = () => {
    if (!first) return
    const result = speak(first.text, lang)
    if (result === 'no-voice') toast('This computer has no Malayalam voice. Try English, or install one in the system settings.')
    if (result === 'unsupported') toast('This browser cannot speak text aloud.')
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card>
        <CardHeader
          title="Call a group"
          description="A short prepared message in the owner’s voice. The customer presses 1 to book or 9 to stop the calls."
        />
        <CardContent className="space-y-5">
          {!config.connected && (
            <Warning>
              The phone line is not connected. <Link to="/voice?tab=setup" className="font-medium underline">Finish the phone setup</Link> first.
            </Warning>
          )}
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
            <Field label="Script" hint={data ? `About ${formatSeconds(data.seconds_est)} long` : undefined}>
              <NativeSelect value={scriptKey} onChange={(e) => setScriptKey(e.target.value)} aria-label="Script">
                {scripts.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name}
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
          {blockedByHours && (
            <Warning>
              Calls are allowed only between {config.calling_start} and {config.calling_end}, and it is outside those hours now. Choose “Tomorrow 10 AM”, or
              change the hours under <Link to="/voice?tab=setup" className="font-medium underline">Phone setup</Link>.
            </Warning>
          )}

          <div className="rounded-2xl border border-border bg-surface-2 p-4">
            <p className="flex items-center gap-2 text-sm">
              <Users className="size-4 text-primary" />
              <span className="text-xl font-semibold tabular-nums">{preview.isPending ? '…' : sendable}</span> customers will be called
            </p>
            {data && (
              <>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.total_matching} in the group · {data.excluded.do_not_contact} asked not to be contacted · {data.excluded.recently_called} called in the last few days
                </p>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-muted-foreground">Likely to answer</dt>
                    <dd className="font-semibold tabular-nums">about {data.estimate.answered}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Call cost</dt>
                    <dd className="font-semibold tabular-nums">{rupees(data.estimate.calls_cost)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">WhatsApp for unanswered</dt>
                    <dd className="font-semibold tabular-nums">{config.whatsapp_fallback ? rupees(data.estimate.fallback_cost) : 'off'}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  Planning figure: about 55% answer. Total about <span className="font-semibold text-foreground">{rupees(data.estimate.total)}</span>.
                  {config.max_retries > 0 && ' Unanswered calls are tried once more a few hours later.'}
                </p>
              </>
            )}
          </div>

          <div className="flex justify-end">
            <Button onClick={() => setConfirmOpen(true)} disabled={!ready || sendable === 0 || blockedByHours} loading={start.isPending}>
              <Phone /> {when === 'now' ? 'Start' : 'Schedule'} {sendable} calls
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {first && (
          <WaPreview
            title={`Call to ${first.customer.name}`}
            subtitle={`from ${formatPhone(config.caller_number)}`}
            text={first.text}
            lang={lang}
            footer={
              <span className="flex items-center justify-between gap-2">
                <span>Keypad: 1 = book · 9 = stop</span>
                {canSpeak() && (
                  <Button variant="secondary" size="xs" onClick={listen}>
                    <Volume2 /> Listen
                  </Button>
                )}
              </span>
            }
          />
        )}
        <Card>
          <CardHeader title="Who is in this group" description={data ? `${sendable} will be called` : undefined} />
          <CardContent className="pt-3">
            {data && data.recipients.length === 0 ? (
              <p className="text-sm text-muted-foreground">No one to call in this group right now.</p>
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
        title={`${when === 'now' ? 'Start' : 'Schedule'} ${sendable} calls?`}
        description={`“${scripts.find((s) => s.key === scriptKey)?.name ?? ''}” will be played in the owner’s voice${config.whatsapp_fallback ? ', with a WhatsApp message for anyone who does not answer' : ''}. Demo mode: no real call is placed.`}
        confirmLabel={when === 'now' ? 'Start calling' : 'Schedule for tomorrow 10 AM'}
        onConfirm={confirm}
      />
    </div>
  )
}
