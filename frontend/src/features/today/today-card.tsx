import { ChevronRight, MessageCircleMore, Phone, PhoneCall, PhoneOff, Quote, TriangleAlert, Wrench, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { MouseEvent, ReactNode, Ref } from 'react'
import { Link } from 'react-router'
import { TONE_DOT, type Tone } from '@/lib/tones'
import { Plate } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { ContactButtons } from '@/features/actions/contact-buttons'
import { VOICE_OUTCOME_META, VOICE_STATUS_META } from '@/features/voice/voice-meta'
import { WA_STATUS_META, WA_TAG_META } from '@/features/whatsapp/wa-meta'
import { useActions, type FollowUpTarget } from '@/features/actions/context'
import type { TodayItem, VehicleSearchResult } from '@/lib/api/types'
import { diffDays, todayISO } from '@/lib/dates'
import { formatAgo, formatDate, formatDay, formatDue, formatWhen } from '@/lib/format'
import { RESULT_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { vehicleLabel } from '@/lib/vehicle'

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0])
}

function statusOf(item: TodayItem): { label: string; tone: Tone } {
  const today = todayISO()
  if (item.missed_booking) return { label: 'Missed booking', tone: 'rose' }
  if (item.bucket === 'callback') {
    const late = item.next_action_date ? diffDays(today, item.next_action_date) : 0
    return { label: late > 0 ? `Callback ${late}d late` : 'Callback today', tone: 'amber' }
  }
  if (item.bucket === 'arriving') return { label: 'Booked for today', tone: 'violet' }
  return { label: formatDue(item.due_date, today), tone: item.bucket === 'overdue' ? 'rose' : 'blue' }
}

export function toTarget(item: TodayItem): FollowUpTarget {
  return {
    cycle_id: item.cycle_id,
    customer: item.customer,
    vehicle: item.vehicle,
    due_date: item.due_date,
    status: item.status,
    booked_date: item.booked_date,
    missed_booking: item.missed_booking,
    schedule: item.schedule,
  }
}

function toVehiclePreset(item: TodayItem): VehicleSearchResult {
  return {
    ...item.vehicle,
    customer: item.customer,
    interval_months: item.schedule.interval_months,
    open_cycle: { id: item.cycle_id, status: item.status, due_date: item.due_date, booked_date: item.booked_date },
  }
}

function Line({ icon: Icon, iconClass, children }: { icon: LucideIcon; iconClass?: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2.5">
      <Icon className={cn('mt-0.5 size-4 text-subtle', iconClass)} />
      <span className="min-w-0">{children}</span>
    </li>
  )
}

export function TodayCard({ item, ref }: { item: TodayItem; ref?: Ref<HTMLElement> }) {
  const actions = useActions()
  const status = statusOf(item)
  const target = toTarget(item)
  const last = item.last_followup
  const lastMeta = last ? RESULT_META[last.result] : null
  const arriving = item.bucket === 'arriving'

  // The whole card opens the follow-up (or the job card, for arrivals). Taps on its own
  // buttons and links keep their own behaviour.
  const open = () => (arriving ? actions.newJobCard(toVehiclePreset(item)) : actions.openFollowUp(target))
  const onCardClick = (e: MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('a, button, [role="button"], input, [data-radix-popper-content-wrapper]')) return
    if (window.getSelection()?.toString()) return
    open()
  }

  const TEXT: Record<Tone, string> = {
    neutral: 'text-muted-foreground',
    primary: 'text-primary',
    blue: 'text-sky-600 dark:text-sky-400',
    amber: 'text-amber-600 dark:text-amber-400',
    orange: 'text-orange-600 dark:text-orange-400',
    rose: 'text-rose-600 dark:text-rose-400',
    violet: 'text-violet-600 dark:text-violet-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
  }

  return (
    <motion.article
      ref={ref}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
      transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
      onClick={onCardClick}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          open()
        }
      }}
      tabIndex={0}
      aria-label={`${item.customer.name}, ${status.label}. Open follow-up`}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border glass-card transition-[box-shadow,border-color,transform] hover:-translate-y-0.5 hover:shadow-pop focus-visible:ring-2 focus-visible:ring-primary/50"
    >
      {/* status strip: what needs doing, at a glance */}
      <div className="flex items-center justify-between px-4 pt-3.5">
        <span className={cn('flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-wider', TEXT[status.tone])}>
          <span className={cn('size-1.5 rounded-full', TONE_DOT[status.tone])} />
          {status.label}
        </span>
        {item.attempts > 1 && (
          <span className="text-[0.6875rem] font-medium text-subtle">{ordinal(item.attempts + 1)} try</span>
        )}
      </div>

      {/* who and which car: the plate is what the front desk reads out */}
      <div className="flex items-start justify-between gap-3 px-4 pt-2">
        <div className="min-w-0">
          <Link to={`/customers/${item.customer.id}`} className="block truncate text-[1.0625rem] font-semibold tracking-tight hover:text-primary">
            {item.customer.name}
          </Link>
          <p className="mt-0.5 truncate text-[0.8125rem] text-muted-foreground">{vehicleLabel(item.vehicle)}</p>
        </div>
        <Plate value={item.vehicle.registration_number} size="md" tone={status.tone} className="shrink-0" />
      </div>

      <ul className="mx-4 mt-3.5 space-y-2 border-t border-border/70 pt-3.5 text-[0.8125rem]">
        <Line icon={Phone}>
          <span className="font-medium tabular-nums tracking-wide">{item.customer.phone}</span>
          {item.customer.do_not_contact && <span className="ml-2 text-xs font-semibold text-rose-600">Do not contact</span>}
        </Line>
        <Line icon={Wrench}>
          Serviced {item.schedule.last_service_date ? formatDate(item.schedule.last_service_date, 'd MMM yyyy') : 'date not recorded'}
          <span className="text-muted-foreground"> · every {item.schedule.interval_months} mo</span>
        </Line>
        {last && lastMeta ? (
          <Line icon={lastMeta.icon}>
            <span className="font-medium">{lastMeta.label}</span>
            <span className="text-muted-foreground" title={`${formatWhen(last.contacted_at)} · ${last.user_name}`}>
              {' '}
              · {formatAgo(last.contacted_at)} · {last.user_name.split(' ')[0]}
            </span>
          </Line>
        ) : (
          <Line icon={PhoneOff}>
            <span className="text-muted-foreground">Not contacted yet</span>
          </Line>
        )}
        {item.whatsapp && (
          <Line icon={MessageCircleMore} iconClass="text-emerald-600">
            <span className="font-medium">
              {item.whatsapp.replied && item.whatsapp.tag
                ? `WhatsApp reply: ${WA_TAG_META[item.whatsapp.tag].label.toLowerCase()}`
                : item.whatsapp.status === 'opened'
                  ? 'Opened in WhatsApp'
                  : `WhatsApp ${WA_STATUS_META[item.whatsapp.status].label.toLowerCase()}`}
            </span>
            <span className="text-muted-foreground">
              {' '}
              · {formatAgo(item.whatsapp.sent_at)}
              {!item.whatsapp.replied && item.whatsapp.mode === 'api' ? ' · no reply yet' : ''}
            </span>
          </Line>
        )}
        {item.voice && item.voice.status !== 'scheduled' && (
          <Line icon={PhoneCall} iconClass="text-sky-600">
            <span className="font-medium">
              Voice call: {(VOICE_OUTCOME_META[item.voice.outcome]?.label ?? VOICE_STATUS_META[item.voice.status].label).toLowerCase()}
            </span>
            <span className="text-muted-foreground"> · {formatAgo(item.voice.at)}</span>
          </Line>
        )}
        {last?.note && (
          <Line icon={Quote}>
            <span className="line-clamp-2 italic text-muted-foreground">{last.note}</span>
          </Line>
        )}
        {item.missed_booking && item.booked_date && (
          <Line icon={TriangleAlert} iconClass="text-rose-500">
            <span className="font-medium text-rose-700 dark:text-rose-300">Booked for {formatDay(item.booked_date)}, didn't come</span>
          </Line>
        )}
      </ul>

      <div className="mt-auto flex items-center gap-2 px-4 pb-4 pt-4">
        {arriving ? (
          <>
            <Button size="sm" onClick={() => actions.newJobCard(toVehiclePreset(item))}>
              <Wrench /> Open job card
            </Button>
            <ContactButtons compact target={{ customer: item.customer, vehicle: item.vehicle, dueDate: item.due_date }} />
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => actions.openFollowUp(target)}>
              Reschedule
            </Button>
          </>
        ) : (
          <>
            <ContactButtons
              className="flex-1 sm:flex-none"
              target={{ customer: item.customer, vehicle: item.vehicle, dueDate: item.due_date, followUp: target }}
            />
            <Button variant="secondary" size="sm" className="ml-auto" onClick={() => actions.openFollowUp(target)}>
              Log result <ChevronRight className="-mr-1" />
            </Button>
          </>
        )}
      </div>
    </motion.article>
  )
}
