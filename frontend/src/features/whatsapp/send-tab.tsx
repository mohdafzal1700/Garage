import { Bell, ExternalLink, Hash, HeartHandshake, Link2, Megaphone, MessageSquareText, Send, UserRound, Wrench, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { IS_DEMO, errorMessage } from '@/lib/api/client'
import type { CustomerListItem, MessageLanguage, WaConfig, WaKind, WaMode } from '@/lib/api/types'
import { formatPhone, isValidPhone, whatsappHref } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatReg, vehicleLabel } from '@/lib/vehicle'
import { renderTemplate } from '@/lib/whatsapp'
import { useSettings } from '@/queries/admin'
import { useCustomer } from '@/queries/operations'
import { useSendWhatsApp, useWaTemplates, useWaWindow } from '@/queries/whatsapp'
import { CategoryBadge, CustomerPicker, WA_KIND_META, WaPreview, rupees } from './wa-meta'

const KIND_ICON: Record<WaKind, LucideIcon> = {
  due_reminder: Bell,
  thank_you: HeartHandshake,
  followup: Wrench,
  poster: Megaphone,
  link: Link2,
  message: MessageSquareText,
}
const KIND_ORDER: WaKind[] = ['due_reminder', 'thank_you', 'followup', 'poster', 'link', 'message']

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h4 className="flex items-center gap-2 text-sm font-semibold">
        <span className="grid size-5 place-items-center rounded-full bg-primary text-[0.6875rem] font-bold text-primary-foreground">{n}</span>
        {title}
      </h4>
      {children}
    </section>
  )
}

export function SendTab({ config }: { config: WaConfig }) {
  const settings = useSettings().data
  const templateData = useWaTemplates().data
  const templates = useMemo(() => templateData ?? [], [templateData])
  const send = useSendWhatsApp()

  const [who, setWho] = useState<'customer' | 'number'>('customer')
  const [customer, setCustomer] = useState<CustomerListItem | null>(null)
  const [vehicleId, setVehicleId] = useState<number | null>(null)
  const [phone, setPhone] = useState('')
  const [kind, setKind] = useState<WaKind>('due_reminder')
  const [source, setSource] = useState<'template' | 'free'>('template')
  const [templateKey, setTemplateKey] = useState('')
  const [lang, setLang] = useState<MessageLanguage>(settings?.message_language ?? 'en')
  const [freeText, setFreeText] = useState('')
  const [mode, setMode] = useState<WaMode>(config.mode)

  useEffect(() => setMode(config.mode), [config.mode])

  const detail = useCustomer(customer?.id ?? 0).data
  const win = useWaWindow(who === 'customer' ? (customer?.id ?? null) : null).data
  const vehicle = detail?.vehicles.find((v) => v.id === vehicleId) ?? detail?.vehicles[0] ?? null

  const kindTemplates = templates.filter((t) => t.kind === kind)
  const approved = kindTemplates.filter((t) => t.status === 'approved')
  const template = approved.find((t) => t.key === templateKey) ?? null

  useEffect(() => {
    if (kind === 'message') {
      setSource('free')
      return
    }
    if (!approved.some((t) => t.key === templateKey)) setTemplateKey(approved[0]?.key ?? '')
  }, [kind, templates, templateKey, approved])

  const needs = (k: WaKind) => (k === 'due_reminder' || k === 'thank_you' ? 'vehicle' : k === 'followup' ? 'customer' : 'none')
  const kindReady = (k: WaKind) => {
    const need = needs(k)
    if (need === 'vehicle') return !!vehicle
    if (need === 'customer') return who === 'customer' && !!customer
    return true
  }
  const kindReason = (k: WaKind) =>
    needs(k) === 'vehicle' ? 'Choose a customer with a vehicle first' : needs(k) === 'customer' ? 'Choose a customer first' : ''

  const body = lang === 'ml' ? template?.text_ml || template?.text_en || '' : (template?.text_en ?? '')
  const waiting = who === 'customer' && !customer
  const rendered =
    source === 'free'
      ? freeText
      : waiting
        ? ''
        : renderTemplate(body, {
          customerName: customer?.name ?? 'there',
          vehicle,
          dueDate: vehicle?.schedule.next_due_date ?? null,
          garageName: settings?.name ?? 'our garage',
          garagePhone: formatPhone(settings?.phone ?? ''),
        })

  const recipientOk = who === 'customer' ? !!customer && !customer.do_not_contact : isValidPhone(phone)
  const windowOpen = who === 'customer' && !!win?.window_open
  const blockedFree = source === 'free' && mode === 'api' && !windowOpen
  const category = source === 'free' ? 'utility' : (template?.category ?? 'utility')
  const cost = mode === 'api' ? (category === 'marketing' ? config.rate_marketing : config.rate_utility) : 0
  const canSend =
    recipientOk && rendered.trim().length > 0 && !blockedFree && (source === 'free' || !!template) && (mode === 'tap' || config.connected)

  const onSend = () =>
    send.mutate(
      {
        customer_id: who === 'customer' ? (customer?.id ?? null) : null,
        phone: who === 'number' ? phone : undefined,
        vehicle_id: kind === 'poster' || kind === 'link' ? null : (vehicle?.id ?? null),
        cycle_id: vehicle?.current_cycle?.id ?? null,
        kind,
        template_key: source === 'template' ? (template?.key ?? null) : null,
        language: lang,
        text: rendered,
        mode,
        free_form: source === 'free',
      },
      {
        onSuccess: ({ message, warnings }) => {
          warnings.forEach((w) => toast.warning(w))
          if (mode === 'tap') {
            const href = whatsappHref(message.phone, message.text)
            if (IS_DEMO) {
              toast.success('Logged: opened in WhatsApp', {
                description: 'Demo mode: nothing is really sent.',
                action: { label: 'Open WhatsApp', onClick: () => window.open(href, '_blank', 'noopener') },
              })
            } else {
              window.open(href, '_blank', 'noopener')
              toast.success('Opened in WhatsApp')
            }
          } else {
            toast.success(`Sent to ${message.customer?.name ?? formatPhone(message.phone)}`)
          }
          setFreeText('')
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    )

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card>
        <CardHeader
          title="Send a message"
          description="One customer at a time. Pick who, what and the wording."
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
        <CardContent className="space-y-6">
          <Step n={1} title="Send to">
            <Segmented
              size="sm"
              value={who}
              onChange={setWho}
              options={[
                { value: 'customer', label: 'Customer', icon: <UserRound /> },
                { value: 'number', label: 'Any number', icon: <Hash /> },
              ]}
            />
            {who === 'customer' ? (
              customer ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{customer.name}</p>
                    <p className="text-xs text-muted-foreground">{formatPhone(customer.phone)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {mode === 'api' && (
                      <Badge tone={windowOpen ? 'emerald' : 'neutral'} dot>
                        {windowOpen ? '24-hour window open' : 'Window closed'}
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setCustomer(null)
                        setVehicleId(null)
                      }}
                    >
                      Change
                    </Button>
                  </div>
                  {detail && detail.vehicles.length > 1 && (
                    <div className="w-full sm:w-72">
                      <NativeSelect value={vehicle?.id ?? ''} onChange={(e) => setVehicleId(Number(e.target.value))} aria-label="Vehicle">
                        {detail.vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {vehicleLabel(v)} · {formatReg(v.registration_number)}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  )}
                </div>
              ) : (
                <CustomerPicker onPick={setCustomer} />
              )
            ) : (
              <Field hint="Messages to numbers that are not customers cannot use due-date details." error={phone && !isValidPhone(phone) ? 'Enter a 10-digit mobile number.' : undefined}>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98470 12345" aria-label="Mobile number" />
              </Field>
            )}
          </Step>

          <Step n={2} title="What to send">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {KIND_ORDER.map((k) => {
                const Icon = KIND_ICON[k]
                const ready = kindReady(k)
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={!ready}
                    title={ready ? undefined : kindReason(k)}
                    onClick={() => setKind(k)}
                    aria-pressed={kind === k}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                      kind === k ? 'border-primary bg-primary-soft text-primary-soft-foreground' : 'border-border bg-surface hover:border-border-strong',
                    )}
                  >
                    <Icon className="size-4" />
                    <span className="text-[0.8125rem] font-semibold">{WA_KIND_META[k].label}</span>
                    <span className="text-[0.6875rem] text-muted-foreground">{WA_KIND_META[k].hint}</span>
                  </button>
                )
              })}
            </div>
          </Step>

          <Step n={3} title="Message">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {kind !== 'message' ? (
                <Segmented
                  size="sm"
                  value={source}
                  onChange={setSource}
                  options={[
                    { value: 'template', label: 'Approved template' },
                    { value: 'free', label: 'Free-form message' },
                  ]}
                />
              ) : (
                <span className="text-xs text-muted-foreground">Type your own message.</span>
              )}
              <Segmented
                size="sm"
                value={lang}
                onChange={setLang}
                options={[
                  { value: 'en', label: 'English' },
                  { value: 'ml', label: 'മലയാളം' },
                ]}
              />
            </div>

            {source === 'template' ? (
              approved.length === 0 ? (
                <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  No approved template for “{WA_KIND_META[kind].label}” yet. Add one under Templates, or use a free-form message.
                </p>
              ) : (
                <Field>
                  <NativeSelect value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} aria-label="Template">
                    {approved.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name} · {t.category}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              )
            ) : (
              <Field>
                <Textarea value={freeText} onChange={(e) => setFreeText(e.target.value)} rows={4} maxLength={1000} lang={lang} placeholder="Type the message" />
              </Field>
            )}

            {blockedFree && (
              <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                Automatic sending can send free text only inside the 24-hour window after the customer replies. Use an approved template, or switch to
                tap-to-send (you type it in WhatsApp yourself, no window rule).
              </p>
            )}
            {mode === 'tap' && (
              <p className="text-xs text-muted-foreground">Tap-to-send opens WhatsApp with the message typed in. Staff press send there. It is free.</p>
            )}
          </Step>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-sm text-muted-foreground">
              {mode === 'tap' ? (
                'Cost: free'
              ) : (
                <>
                  Estimated cost: <span className="font-semibold text-foreground">{rupees(cost)}</span>
                </>
              )}
            </p>
            <Button onClick={onSend} loading={send.isPending} disabled={!canSend}>
              {mode === 'tap' ? <ExternalLink /> : <Send />}
              {mode === 'tap' ? 'Open in WhatsApp' : 'Send on WhatsApp'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <WaPreview
          title={who === 'customer' ? (customer?.name ?? 'Recipient') : (phone ? formatPhone(phone) : 'Recipient')}
          subtitle={who === 'customer' ? (customer ? formatPhone(customer.phone) : 'Pick who to send to') : `from ${formatPhone(config.number)}`}
          text={rendered}
          lang={lang}
          poster={source === 'template' && template?.has_image ? template.image_title : null}
          footer={
            <span className="flex items-center justify-between gap-2">
              <span>{mode === 'tap' ? 'Sent from the shop’s own WhatsApp' : `Sent from ${formatPhone(config.number)}`}</span>
              {source === 'template' && template && <CategoryBadge category={template.category} />}
            </span>
          }
        />
        <p className="px-1 text-xs text-muted-foreground">WhatsApp sends the approved wording; only the filled-in details change.</p>
      </div>
    </div>
  )
}
