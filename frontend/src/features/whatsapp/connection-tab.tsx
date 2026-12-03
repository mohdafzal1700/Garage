import { CircleCheck, PlugZap, Unplug } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { errorMessage } from '@/lib/api/client'
import type { WaChecklistKey, WaConfig, WaQuality } from '@/lib/api/types'
import { formatPhone } from '@/lib/format'
import type { Tone } from '@/lib/tones'
import { cn } from '@/lib/utils'
import { useUpdateWaConfig } from '@/queries/whatsapp'
import { rupees } from './wa-meta'

const CHECKLIST: { key: WaChecklistKey; title: string; hint: string }[] = [
  { key: 'business_verified', title: 'Business verified with Meta', hint: 'Needs your business documents (GST or shop licence). It can take days, so start early.' },
  { key: 'number_ready', title: 'A number for the API', hint: 'It cannot already be on a normal WhatsApp app, unless your provider supports “coexistence” (the Business app keeps working).' },
  { key: 'templates_approved', title: 'Templates approved', hint: 'At least the due reminder must be approved.' },
  { key: 'payment_method', title: 'Payment method added', hint: 'Meta charges per message. Choose INR billing when you create the account (confirm with Meta).' },
  { key: 'webhook', title: 'Replies and delivery updates connected', hint: 'The server must receive replies and delivery status from WhatsApp.' },
]

const QUALITY: Record<WaQuality, { label: string; tone: Tone; hint: string }> = {
  green: { label: 'Good', tone: 'emerald', hint: 'Customers rarely block or report you.' },
  yellow: { label: 'Medium', tone: 'amber', hint: 'Some blocks. Send fewer messages and keep them factual.' },
  red: { label: 'Low', tone: 'rose', hint: 'Sending limits may be cut. Pause marketing messages.' },
}

function Choice({
  selected,
  disabled,
  title,
  badge,
  children,
  onClick,
}: {
  selected: boolean
  disabled?: boolean
  title: string
  badge?: ReactNode
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        selected ? 'border-primary bg-primary-soft/60 ring-1 ring-primary/30' : 'border-border bg-surface hover:border-border-strong',
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        {badge}
      </span>
      <span className="text-[0.8125rem] text-muted-foreground">{children}</span>
    </button>
  )
}

export function ConnectionTab({ config, owner }: { config: WaConfig; owner: boolean }) {
  const update = useUpdateWaConfig()
  const [vendorName, setVendorName] = useState(config.vendor_name)
  const [utility, setUtility] = useState(String(config.rate_utility))
  const [marketing, setMarketing] = useState(String(config.rate_marketing))
  useEffect(() => {
    setVendorName(config.vendor_name)
    setUtility(String(config.rate_utility))
    setMarketing(String(config.rate_marketing))
  }, [config.vendor_name, config.rate_utility, config.rate_marketing])

  const patch = (payload: Partial<WaConfig>, success?: string) =>
    update.mutate(payload, {
      onSuccess: () => success && toast.success(success),
      onError: (err) => toast.error(errorMessage(err)),
    })

  const ready = CHECKLIST.filter((c) => config.checklist[c.key]).length
  const quality = QUALITY[config.quality]

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="WhatsApp connection"
          description="Each garage sends from its own WhatsApp number, so customers recognise it."
          action={
            config.connected ? (
              <Button variant="destructive-soft" size="sm" disabled={!owner} onClick={() => patch({ connected: false }, 'Disconnected. Back to tap-to-send.')} loading={update.isPending}>
                <Unplug /> Disconnect
              </Button>
            ) : (
              <Button size="sm" disabled={!owner || ready < CHECKLIST.length} onClick={() => patch({ connected: true, mode: 'api' }, 'Connected. Automatic sending is on.')} loading={update.isPending}>
                <PlugZap /> Connect (demo)
              </Button>
            )
          }
        />
        <CardContent className="space-y-5">
          <dl className="grid gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Number</dt>
              <dd className="mt-0.5 text-sm font-semibold tabular-nums">{formatPhone(config.number)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Status</dt>
              <dd className="mt-0.5">{config.connected ? <Badge tone="emerald" dot>Connected</Badge> : <Badge tone="neutral" dot>Not connected</Badge>}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Quality rating</dt>
              <dd className="mt-0.5" title={quality.hint}>
                <Badge tone={quality.tone} dot>{quality.label}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Daily sending limit</dt>
              <dd className="mt-0.5 text-sm font-semibold tabular-nums">{config.daily_limit} people</dd>
            </div>
          </dl>

          <div className="grid gap-3 sm:grid-cols-2">
            <Choice
              selected={config.mode === 'tap'}
              disabled={!owner}
              title="Tap-to-send"
              badge={<Badge tone="emerald">Free</Badge>}
              onClick={() => patch({ mode: 'tap' })}
            >
              Staff press send in the shop’s own WhatsApp. Works today with no approval. Good for the first months.
            </Choice>
            <Choice
              selected={config.mode === 'api'}
              disabled={!owner || !config.connected}
              title="Automatic"
              badge={<Badge tone="violet">Per-message fee</Badge>}
              onClick={() => patch({ mode: 'api' })}
            >
              {config.connected ? 'Messages and rules send by themselves, with delivery status and replies in the inbox.' : 'Finish the checklist and connect to turn this on.'}
            </Choice>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Setup checklist"
          description={`${ready} of ${CHECKLIST.length} ready. Automatic sending needs all of them.`}
          action={<Badge tone={ready === CHECKLIST.length ? 'emerald' : 'amber'}>{ready}/{CHECKLIST.length}</Badge>}
        />
        <CardContent>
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
          <p className="pt-2 text-xs text-muted-foreground">Meta’s free test number can message up to 5 numbers you add while you build.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="How you connect" description="Use a provider to start quickly, or connect directly to Meta later to avoid the provider’s markup." />
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice selected={config.vendor === 'vendor'} disabled={!owner} title="Through a provider" onClick={() => patch({ vendor: 'vendor' })}>
              Easier setup and support. The provider adds a monthly fee or a markup on each message.
            </Choice>
            <Choice selected={config.vendor === 'direct'} disabled={!owner} title="Directly with Meta" onClick={() => patch({ vendor: 'direct' })}>
              No markup, but more setup work. Best once you have many shops.
            </Choice>
          </div>
          {config.vendor === 'vendor' && (
            <Field label="Provider name">
              <Input
                value={vendorName}
                disabled={!owner}
                onChange={(e) => setVendorName(e.target.value)}
                onBlur={() => vendorName !== config.vendor_name && patch({ vendor_name: vendorName })}
                maxLength={40}
                placeholder="For example: WATI or AiSensy"
              />
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice selected={config.payer === 'garage'} disabled={!owner} title="The garage pays Meta" onClick={() => patch({ payer: 'garage' })}>
              The garage adds its own payment method. You charge only your subscription.
            </Choice>
            <Choice selected={config.payer === 'platform'} disabled={!owner} title="We pay and re-bill" onClick={() => patch({ payer: 'platform' })}>
              We pay Meta and add the message cost to your bill. More work to run.
            </Choice>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Message prices" description="Used for the cost estimates. Confirm current rates with Meta or your provider." />
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Utility message (₹)" hint="A reminder or confirmation about an existing booking or service.">
              <Input
                type="number"
                step="0.001"
                min={0}
                value={utility}
                disabled={!owner}
                onChange={(e) => setUtility(e.target.value)}
                onBlur={() => Number(utility) !== config.rate_utility && patch({ rate_utility: Number(utility) })}
              />
            </Field>
            <Field label="Marketing message (₹)" hint="Offers and posters. Meta decides each template’s category.">
              <Input
                type="number"
                step="0.001"
                min={0}
                value={marketing}
                disabled={!owner}
                onChange={(e) => setMarketing(e.target.value)}
                onBlur={() => Number(marketing) !== config.rate_marketing && patch({ rate_marketing: Number(marketing) })}
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Planning rates for India in 2026: utility about {rupees(0.115)} to {rupees(0.145)}, marketing about {rupees(0.86)}. GST may be added.
            Sources disagree on whether replies inside the 24-hour window are charged, so confirm that too.
          </p>
          {!owner && <p className="text-xs text-muted-foreground">Only the owner can change the connection.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
