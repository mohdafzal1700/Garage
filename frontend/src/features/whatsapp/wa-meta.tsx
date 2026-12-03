import { Check, CheckCheck, Clock, ExternalLink, Eye, Search, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { WhatsAppIcon } from '@/components/ui/brand'
import { Input } from '@/components/ui/input'
import type {
  CustomerListItem,
  MessageLanguage,
  WaCategory,
  WaConfig,
  WaEventKey,
  WaKind,
  WaReplyTag,
  WaSegment,
  WaStatus,
} from '@/lib/api/types'
import { formatPhone } from '@/lib/format'
import type { Tone } from '@/lib/tones'
import { cn } from '@/lib/utils'
import { formatReg } from '@/lib/vehicle'
import { useCustomers } from '@/queries/operations'

/* ------------------------------------------------------------------- labels */

export const WA_STATUS_META: Record<WaStatus, { label: string; tone: Tone; icon: LucideIcon }> = {
  opened: { label: 'Opened in WhatsApp', tone: 'blue', icon: ExternalLink },
  scheduled: { label: 'Scheduled', tone: 'violet', icon: Clock },
  sent: { label: 'Sent', tone: 'neutral', icon: Check },
  delivered: { label: 'Delivered', tone: 'emerald', icon: CheckCheck },
  read: { label: 'Read', tone: 'primary', icon: Eye },
  failed: { label: 'Failed', tone: 'rose', icon: TriangleAlert },
}

export const WA_KIND_META: Record<WaKind, { label: string; hint: string }> = {
  due_reminder: { label: 'Due reminder', hint: 'Service is due' },
  thank_you: { label: 'Thank-you', hint: 'After a completed service' },
  followup: { label: 'Follow-up', hint: 'Missed booking, tried to call' },
  poster: { label: 'Offer or poster', hint: 'Marketing message' },
  link: { label: 'Booking or location', hint: 'How to book or find us' },
  message: { label: 'Message', hint: 'Type your own text' },
}

export const WA_CATEGORY_META: Record<WaCategory, { label: string; tone: Tone; hint: string }> = {
  utility: { label: 'Utility', tone: 'emerald', hint: 'About an existing booking or service' },
  marketing: { label: 'Marketing', tone: 'violet', hint: 'Offers and promotions. Costs more.' },
}

export const WA_TAG_META: Record<WaReplyTag, { label: string; tone: Tone }> = {
  book: { label: 'Wants to book', tone: 'emerald' },
  call_me: { label: 'Call me', tone: 'amber' },
  question: { label: 'Question', tone: 'blue' },
  stop: { label: 'Stop', tone: 'rose' },
}

export const WA_EVENT_UNIT: Record<WaEventKey, string> = {
  reminder_before_due: 'days before the due date',
  thank_you_after_service: 'days after completion',
  missed_booking: 'days after the booked day',
  no_reply_call_task: 'days without a reply',
  seasonal_offer: 'days before the season',
}

export const WA_SEGMENT_META: Record<WaSegment, { label: string; hint: string }> = {
  overdue: { label: 'Overdue', hint: 'Service date has passed' },
  due_7: { label: 'Due in 7 days', hint: 'Open cycles due this week' },
  due_30: { label: 'Due in 30 days', hint: 'Open cycles due this month' },
  no_visit_12m: { label: 'Not seen in 12 months', hint: 'No service for a year' },
}

/** ₹ with up to three decimals: per-message rates are fractions of a rupee. */
export function rupees(n: number) {
  if (n >= 10) return `₹${n.toFixed(0)}`
  const [whole = '0', fraction = ''] = n.toFixed(3).replace(/0+$/, '').split('.')
  return `₹${whole}.${fraction.padEnd(2, '0')}`
}

export const languageOf = (lang: MessageLanguage) => (lang === 'ml' ? 'ml' : 'en')

/* ------------------------------------------------------------------- badges */

export function StatusBadge({ status }: { status: WaStatus }) {
  const meta = WA_STATUS_META[status]
  return (
    <Badge tone={meta.tone}>
      <meta.icon />
      {meta.label}
    </Badge>
  )
}

export function CategoryBadge({ category, className }: { category: WaCategory; className?: string }) {
  const meta = WA_CATEGORY_META[category]
  return (
    <Badge tone={meta.tone} className={className} title={meta.hint}>
      {meta.label}
    </Badge>
  )
}

export function ConnectionBadge({ config }: { config: WaConfig }) {
  const live = config.connected && config.mode === 'api'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium',
        live
          ? 'border-emerald-500/30 bg-emerald-50 text-emerald-800'
          : 'border-sky-500/30 bg-sky-50 text-sky-800',
      )}
    >
      <span className={cn('size-2 rounded-full', live ? 'bg-emerald-500' : 'bg-sky-500')} />
      {live ? 'Connected' : 'Tap-to-send'} · {formatPhone(config.number)}
    </span>
  )
}

/* ------------------------------------------------------------ phone preview */

export function WaPreview({
  title,
  subtitle,
  text,
  lang = 'en',
  poster,
  footer,
  children,
}: {
  title: string
  subtitle?: string
  text: string
  lang?: MessageLanguage
  poster?: string | null
  footer?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
      <div className="flex items-center gap-2.5 bg-[#008069] px-4 py-3 text-white">
        <span className="grid size-8 place-items-center rounded-full bg-white/20">
          <WhatsAppIcon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{title}</p>
          {subtitle && <p className="truncate text-[0.6875rem] opacity-80">{subtitle}</p>}
        </div>
      </div>
      <div className="min-h-56 space-y-2 bg-[#efeae2] p-4">
        <p className="mx-auto w-fit rounded-md bg-white/80 px-2 py-0.5 text-[0.625rem] font-medium text-[#667781]">Preview</p>
        {text.trim() || poster ? (
          <div className="ml-auto max-w-[95%] overflow-hidden whitespace-pre-wrap rounded-xl rounded-tr-sm bg-[#d9fdd3] text-[0.8125rem] leading-relaxed text-[#111b21] shadow-sm" lang={lang}>
            {poster && (
              <div className="m-1 grid min-h-24 place-items-center rounded-lg bg-gradient-to-br from-primary to-violet-600 px-4 py-5 text-center text-base font-bold text-white">
                {poster}
              </div>
            )}
            <div className="px-3 py-2">
              {text}
              <span className="mt-1 block text-right text-[0.625rem] text-[#667781]">10:42 ✓✓</span>
            </div>
          </div>
        ) : (
          <p className="pt-8 text-center text-xs text-[#667781]">Pick what to send to see the message here.</p>
        )}
        {children}
      </div>
      {footer && <div className="border-t border-border bg-surface-2 px-4 py-2.5 text-xs text-muted-foreground">{footer}</div>}
    </div>
  )
}

/* ---------------------------------------------------------- customer picker */

export function CustomerPicker({ onPick }: { onPick: (customer: CustomerListItem) => void }) {
  const [query, setQuery] = useState('')
  const result = useCustomers(query, 'all')
  const items = result.data?.pages.flatMap((p) => p.results).slice(0, 6) ?? []
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, phone or vehicle number"
          className="pl-10"
          aria-label="Search customers"
        />
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {items.length === 0 && (
          <li className="px-3.5 py-3 text-sm text-muted-foreground">{result.isPending ? 'Searching…' : 'No customers found.'}</li>
        )}
        {items.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              disabled={c.do_not_contact}
              onClick={() => onPick(c)}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{c.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatPhone(c.phone)}
                  {c.vehicles[0] ? ` · ${formatReg(c.vehicles[0].registration_number)}` : ''}
                </span>
              </span>
              {c.do_not_contact && <Badge tone="rose">Do not contact</Badge>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
