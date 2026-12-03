import { CalendarSync, CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/input'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { JobCard } from '@/lib/api/types'
import { addDaysISO, addMonthsISO, todayISO } from '@/lib/dates'
import { formatDate, formatINR } from '@/lib/format'
import { useCompleteJobCard } from '@/queries/operations'

export function CompleteJobDialog({
  job,
  open,
  onOpenChange,
}: {
  job: JobCard
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        {open && <CompleteForm job={job} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function CompleteForm({ job, onDone }: { job: JobCard; onDone: () => void }) {
  const periodic = job.service_type === 'periodic'
  const proposed = addMonthsISO(job.date, job.interval_months)
  const [amount, setAmount] = useState(job.amount ? String(Number(job.amount)) : '')
  const [work, setWork] = useState(job.work_done)
  const [nextDue, setNextDue] = useState(proposed > todayISO() ? proposed : addMonthsISO(todayISO(), job.interval_months))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const complete = useCompleteJobCard()

  const submit = () => {
    const e: Record<string, string> = {}
    if (!amount.trim() || Number.isNaN(Number(amount.replace(/,/g, '')))) e.amount = 'Enter the billed amount.'
    if (periodic && !nextDue) e.next_due_date = 'Confirm the next service date.'
    setErrors(e)
    if (Object.keys(e).length) return
    complete.mutate(
      {
        id: job.id,
        payload: { amount: amount.replace(/,/g, ''), work_done: work, next_due_date: periodic ? nextDue : null },
      },
      {
        onSuccess: (res) => {
          toast.success(`${job.number} completed · ${formatINR(res.job_card.amount)}`, {
            description: res.next_due_date
              ? `Next service due ${formatDate(res.next_due_date)}. The follow-up cycle is closed.`
              : 'Repair only: the service schedule is unchanged.',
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

  return (
    <>
      <DialogHeader
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CircleCheck className="size-5" />
          </span>
        }
        title={`Complete ${job.number}`}
        description={`${job.customer.name} · ${job.vehicle.make} ${job.vehicle.model}`}
      />
      <DialogBody className="space-y-4">
        <Field label="Billed amount (₹)" error={errors.amount}>
          <Input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            autoFocus
            aria-invalid={!!errors.amount}
            className="text-lg font-semibold"
          />
        </Field>
        <Field label="Work done" optional>
          <Textarea value={work} onChange={(e) => setWork(e.target.value)} rows={2} />
        </Field>
        {periodic ? (
          <div className="rounded-2xl border border-primary/25 bg-primary-soft/50 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CalendarSync className="size-4 text-primary" /> Next service
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Proposed: {formatDate(proposed)} ({job.interval_months} months after this visit). Confirm or change it.
            </p>
            <Field className="mt-3" error={errors.next_due_date}>
              <Input
                type="date"
                value={nextDue}
                min={addDaysISO(todayISO(), 1)}
                onChange={(e) => setNextDue(e.target.value)}
                aria-invalid={!!errors.next_due_date}
              />
            </Field>
          </div>
        ) : (
          <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted-foreground">
            Repair-only job: the periodic service schedule stays as it is.
          </p>
        )}
        {errors.non_field_errors && <p className="text-sm text-destructive">{errors.non_field_errors}</p>}
      </DialogBody>
      <DialogFooter className="mt-2">
        <Button variant="secondary" onClick={onDone} disabled={complete.isPending}>
          Not yet
        </Button>
        <Button variant="call" onClick={submit} loading={complete.isPending}>
          <CircleCheck /> Complete job
        </Button>
      </DialogFooter>
    </>
  )
}
