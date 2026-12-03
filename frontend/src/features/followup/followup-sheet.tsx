import {
  CircleCheck,
  CircleExclamationPoint,
  ClockFading,
  CornerDownLeft,
  Footprints,
  Phone,
  TriangleExclamationPoint,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { TONE_ICON } from '@/lib/tones'
import { Plate, WhatsAppIcon } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { DateChips, type DateOption } from '@/components/ui/date-chips'
import { Field, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { Channel, FollowUp, FollowUpPayload, FollowUpResult } from '@/lib/api/types'
import { addDaysISO, diffDays, todayISO } from '@/lib/dates'
import { formatDate, formatDay, formatDue, formatPhone, formatRelativeDay, formatWhen } from '@/lib/format'
import { ELSEWHERE_REASONS, RESULT_META, RESULT_ORDER } from '@/lib/status'
import { MOD_KEY } from '@/lib/platform'
import { cn } from '@/lib/utils'
import { vehicleLabel } from '@/lib/vehicle'
import { useMe } from '@/queries/auth'
import { useCycle, useRecordFollowUp } from '@/queries/operations'
import { useActions, type FollowUpTarget } from '../actions/context'

const DATE_FIELD: Partial<Record<FollowUpResult, { label: string; field: 'booked_date' | 'next_date'; options: DateOption[] }>> = {
  booked: {
    label: 'Visit date',
    field: 'booked_date',
    options: [
      { label: 'Today', days: 0 },
      { label: 'Tomorrow', days: 1 },
      { label: 'In 2 days', days: 2 },
      { label: 'In 3 days', days: 3 },
    ],
  },
  call_later: {
    label: 'Call again on',
    field: 'next_date',
    options: [
      { label: 'Later today', days: 0 },
      { label: 'Tomorrow', days: 1 },
      { label: 'In 3 days', days: 3 },
      { label: 'Next week', days: 7 },
    ],
  },
  no_answer: {
    label: 'Try again on',
    field: 'next_date',
    options: [
      { label: 'Tomorrow', days: 1 },
      { label: 'In 2 days', days: 2 },
      { label: 'In 3 days', days: 3 },
    ],
  },
  not_due_yet: {
    label: 'New due date',
    field: 'next_date',
    options: [
      { label: '+2 weeks', days: 14 },
      { label: '+1 month', months: 1 },
      { label: '+2 months', months: 2 },
      { label: '+3 months', months: 3 },
    ],
  },
}

const QUICK_NOTES: Record<FollowUpResult, string[]> = {
  booked: ['Coming in the morning', 'Coming after office', 'Pick-up requested'],
  call_later: ['Busy, call in the evening', 'Out of station', 'Will confirm with family'],
  no_answer: ['Ringing, no answer', 'Switched off', 'Busy tone'],
  not_due_yet: ['Low km since last service', 'Vehicle not used much'],
  went_elsewhere: ['Under warranty at showroom', 'Closer to office'],
}

function defaultDate(result: FollowUpResult): string | null {
  const today = todayISO()
  if (result === 'no_answer' || result === 'call_later') return addDaysISO(today, 1)
  return null
}

function successMessage(result: FollowUpResult, date: string | null, name: string) {
  const first = name.split(' ')[0] ?? name
  switch (result) {
    case 'booked':
      return `${first} is booked for ${formatRelativeDay(date).toLowerCase() === 'today' ? 'today' : formatDay(date)}`
    case 'call_later':
      return `We'll bring ${first} back on ${formatDay(date)}`
    case 'no_answer':
      return `No answer logged. Try ${first} again on ${formatDay(date)}`
    case 'not_due_yet':
      return `Due date moved to ${formatDate(date)}`
    case 'went_elsewhere':
      return `Follow-up closed for ${first}`
  }
}

interface FollowUpSheetProps {
  target: FollowUpTarget | null
  channel?: Channel
  nonce: number
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function FollowUpSheet({ target, channel, nonce, open, onOpenChange }: FollowUpSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {target && (
          <FollowUpForm key={nonce} target={target} initialChannel={channel} onDone={() => onOpenChange(false)} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function FollowUpForm({
  target,
  initialChannel,
  onDone,
}: {
  target: FollowUpTarget
  initialChannel?: Channel
  onDone: () => void
}) {
  const me = useMe().data
  const actions = useActions()
  const today = todayISO()
  const cycle = useCycle(target.cycle_id)
  const mutation = useRecordFollowUp()

  const [channel, setChannel] = useState<Channel>(initialChannel ?? 'call')
  const [result, setResult] = useState<FollowUpResult | null>(null)
  const [date, setDate] = useState<string | null>(null)
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const dateField = result ? DATE_FIELD[result] : undefined
  const overdueBy = diffDays(today, target.due_date)
  const history = [...(cycle.data?.followups ?? [])].reverse()

  const choose = (r: FollowUpResult) => {
    setResult(r)
    setDate(defaultDate(r))
    setReason(null)
    setErrors({})
  }

  const validate = () => {
    const e: Record<string, string> = {}
    if (!result) e.result = 'Choose what happened on the call.'
    else if (dateField && !date) e[dateField.field] = `Pick the ${dateField.label.toLowerCase()}.`
    else if (result === 'went_elsewhere' && !reason) e.closed_reason = 'Choose a reason.'
    return e
  }

  const submit = () => {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length || !result) return
    const payload: FollowUpPayload = {
      channel,
      result,
      note: note.trim(),
      next_date: dateField?.field === 'next_date' ? date : null,
      booked_date: dateField?.field === 'booked_date' ? date : null,
      closed_reason: result === 'went_elsewhere' ? (reason ?? '') : '',
    }
    mutation.mutate(
      { cycleId: target.cycle_id, payload },
      {
        onSuccess: () => {
          toast.success(successMessage(result, date, target.customer.name), {
            description: `${vehicleLabel(target.vehicle)} · saved by ${me?.full_name ?? 'you'}`,
          })
          onDone()
        },
        onError: (err) => {
          if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
          else toast.error(errorMessage(err))
        },
      },
    )
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit()
  }

  const contactVia = (c: 'call' | 'whatsapp') => {
    setChannel(c)
    const t = { customer: target.customer, vehicle: target.vehicle, dueDate: target.due_date }
    if (c === 'call') actions.call(t)
    else actions.whatsapp(t)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <SheetHeader title="Record follow-up" description="Only a saved result counts as contact.">
        <div className="mt-4 flex items-center gap-3">
          <Avatar name={target.customer.name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{target.customer.name}</p>
            <p className="text-sm text-muted-foreground tabular-nums">{formatPhone(target.customer.phone)}</p>
          </div>
          <div className="flex gap-1.5">
            <Button variant="call" size="icon" onClick={() => contactVia('call')} aria-label="Call">
              <Phone />
            </Button>
            <Button variant="whatsapp" size="icon" onClick={() => contactVia('whatsapp')} aria-label="WhatsApp">
              <WhatsAppIcon />
            </Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Plate value={target.vehicle.registration_number} />
          <span className="text-sm text-muted-foreground">{vehicleLabel(target.vehicle)}</span>
          {target.missed_booking ? (
            <Badge tone="rose">Missed booking</Badge>
          ) : (
            <Badge tone={overdueBy > 0 ? 'rose' : 'blue'}>{formatDue(target.due_date, today)}</Badge>
          )}
        </div>
      </SheetHeader>

      <SheetBody className="space-y-6">
        {target.missed_booking && target.booked_date && (
          <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm dark:border-amber-500/20 dark:bg-amber-500/10">
            <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p>
              Was booked for <b>{formatDay(target.booked_date)}</b> but no job card was opened. Ask if they still want to
              come.
            </p>
          </div>
        )}

        <section>
          <h3 className="mb-2.5 text-[0.8125rem] font-semibold text-muted-foreground">How did it go?</h3>
          <div className="grid grid-cols-2 gap-2">
            {RESULT_ORDER.map((r) => {
              const meta = RESULT_META[r]
              const active = result === r
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => choose(r)}
                  aria-pressed={active}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border p-3 text-left transition-[border-color,background-color,box-shadow] duration-150',
                    r === 'went_elsewhere' && 'col-span-2',
                    active
                      ? 'border-primary bg-primary-soft/60 ring-4 ring-primary/10'
                      : 'border-border bg-surface hover:border-border-strong hover:bg-surface-2',
                  )}
                >
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', TONE_ICON[meta.tone])}>
                    <meta.icon className="size-4.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{meta.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">{meta.hint}</span>
                  </span>
                  {active && <CircleCheck className="size-4.5 shrink-0 text-primary" />}
                </button>
              )
            })}
          </div>
          {errors.result && <InlineError>{errors.result}</InlineError>}
        </section>

        <AnimatePresence initial={false} mode="popLayout">
          {result && (
            <motion.section
              key={result}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              {dateField && (
                <Field label={dateField.label} error={errors[dateField.field]}>
                  <DateChips
                    value={date}
                    onChange={(d) => {
                      setDate(d)
                      setErrors({})
                    }}
                    options={dateField.options}
                    min={result === 'not_due_yet' ? addDaysISO(today, 1) : today}
                    invalid={!!errors[dateField.field]}
                  />
                </Field>
              )}

              {result === 'went_elsewhere' && (
                <Field label="Reason" error={errors.closed_reason}>
                  <div className="flex flex-wrap gap-2">
                    {ELSEWHERE_REASONS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setReason(r)
                          setErrors({})
                        }}
                        aria-pressed={reason === r}
                        className={cn(
                          'h-9 rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors',
                          reason === r
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-border hover:border-border-strong hover:bg-surface-2',
                        )}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    This closes the current follow-up. You can start a new reminder from the customer page.
                  </p>
                </Field>
              )}

              <Field label="Contacted by">
                <Segmented
                  value={channel}
                  onChange={setChannel}
                  stretch
                  label="Contact channel"
                  options={[
                    { value: 'call', label: 'Call', icon: <Phone /> },
                    { value: 'whatsapp', label: 'WhatsApp', icon: <WhatsAppIcon /> },
                    { value: 'in_person', label: 'In person', icon: <Footprints /> },
                  ]}
                />
              </Field>

              <Field label="Note" optional error={errors.note}>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Anything the next person should know"
                  rows={2}
                  maxLength={500}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {QUICK_NOTES[result].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setNote((n) => (n.trim() ? `${n.trim()}. ${q}` : q))}
                      className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground"
                    >
                      + {q}
                    </button>
                  ))}
                </div>
              </Field>
            </motion.section>
          )}
        </AnimatePresence>

        {errors.non_field_errors && <InlineError>{errors.non_field_errors}</InlineError>}

        <section>
          <h3 className="mb-3 flex items-center gap-2 text-[0.8125rem] font-semibold text-muted-foreground">
            <ClockFading className="size-4" /> Earlier attempts
            {history.length > 0 && <span className="text-subtle">· {history.length}</span>}
          </h3>
          {cycle.isPending ? (
            <div className="space-y-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : history.length === 0 ? (
            <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted-foreground">
              First contact for this service. Last service:{' '}
              {target.schedule?.last_service_date ? formatDate(target.schedule.last_service_date) : 'not recorded'}.
            </p>
          ) : (
            <ol className="relative space-y-4 border-l border-border pl-5">
              {history.map((f) => (
                <HistoryItem key={f.id} followUp={f} />
              ))}
            </ol>
          )}
        </section>
      </SheetBody>

      <SheetFooter>
        <p className="hidden min-w-0 flex-1 truncate text-xs text-muted-foreground sm:block">
          Saving as <span className="font-medium text-foreground">{me?.full_name}</span>
          <span className="ml-2 inline-flex items-center gap-1 text-subtle">
            · {MOD_KEY} <CornerDownLeft className="size-3" />
          </span>
        </p>
        <Button variant="secondary" onClick={onDone} className="sm:hidden">
          Cancel
        </Button>
        <Button onClick={submit} loading={mutation.isPending} className="flex-1 sm:flex-none" size="md">
          Save result
        </Button>
      </SheetFooter>
    </div>
  )
}

function HistoryItem({ followUp: f }: { followUp: FollowUp }) {
  const meta = RESULT_META[f.result]
  return (
    <li className="relative">
      <span
        className={cn(
          'absolute -left-[1.9375rem] top-0 grid size-5 place-items-center rounded-full ring-4 ring-white',
          TONE_ICON[meta.tone],
        )}
      >
        <meta.icon className="size-3" />
      </span>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-sm font-medium">{meta.label}</span>
        {f.booked_date && <span className="text-xs text-muted-foreground">for {formatDay(f.booked_date)}</span>}
        {f.next_date && f.result !== 'not_due_yet' && (
          <span className="text-xs text-muted-foreground">· next {formatDay(f.next_date)}</span>
        )}
        {f.result === 'not_due_yet' && f.next_date && (
          <span className="text-xs text-muted-foreground">· due moved to {formatDate(f.next_date)}</span>
        )}
      </div>
      {(f.note || f.closed_reason) && (
        <p className="mt-0.5 text-sm text-muted-foreground">{[f.closed_reason, f.note].filter(Boolean).join(' · ')}</p>
      )}
      <p className="mt-0.5 text-xs text-subtle">
        {formatWhen(f.contacted_at)} · {f.user_name} · {f.channel === 'whatsapp' ? 'WhatsApp' : f.channel === 'in_person' ? 'In person' : 'Call'}
      </p>
    </li>
  )
}

function InlineError({ children }: { children: string }) {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-destructive" role="alert">
      <CircleExclamationPoint className="size-3.5" />
      {children}
    </p>
  )
}
