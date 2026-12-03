import { ArrowUpRight, CalendarDays, CircleCheck, CircleX, Gauge, IndianRupee, Link2, Play, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Plate } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { ErrorState } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { JobCard } from '@/lib/api/types'
import { formatDate, formatINR, formatKm, formatPhone, formatWhen } from '@/lib/format'
import { JOB_STATUS_META, SERVICE_TYPE_META } from '@/lib/status'
import { vehicleLabel } from '@/lib/vehicle'
import { useJobCard, useUpdateJobCard } from '@/queries/operations'
import { CompleteJobDialog } from './complete-job-dialog'

export function JobCardSheet({
  jobId,
  open,
  onOpenChange,
}: {
  jobId: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const job = useJobCard(jobId)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {job.isPending ? (
          <div className="space-y-4 p-6">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-4 w-60" />
            <Skeleton className="h-40" />
          </div>
        ) : job.isError ? (
          <div className="p-6">
            <ErrorState error={job.error} onRetry={() => job.refetch()} />
          </div>
        ) : (
          <JobCardDetail key={job.data.id} job={job.data} onClose={() => onOpenChange(false)} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function JobCardDetail({ job, onClose }: { job: JobCard; onClose: () => void }) {
  const update = useUpdateJobCard()
  const [completeOpen, setCompleteOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const editable = job.status === 'open' || job.status === 'in_progress'
  const status = JOB_STATUS_META[job.status]

  // Initialised once per job; background refetches never overwrite what staff are typing.
  const [form, setForm] = useState(() => toForm(job))
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(job))
  const [errors, setErrors] = useState<Record<string, string>>({})

  const save = (extra?: { status?: 'in_progress' | 'cancelled' }, message?: string) =>
    update.mutateAsync(
      {
        id: job.id,
        payload: {
          complaint: form.complaint,
          work_done: form.work_done,
          parts_notes: form.parts_notes,
          km: form.km ? Number(form.km.replace(/[,\s]/g, '')) : null,
          amount: form.amount ? form.amount.replace(/,/g, '') : null,
          ...extra,
        },
      },
      {
        onSuccess: () => {
          setErrors({})
          toast.success(message ?? 'Job card saved')
        },
        onError: (err) => {
          if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
          else toast.error(errorMessage(err))
        },
      },
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SheetHeader title={job.number} description={`${SERVICE_TYPE_META[job.service_type].label} · opened ${formatWhen(job.created_at)}`}>
        <div className="absolute right-14 top-3 sm:top-5">
          <Badge tone={status.tone}>
            <status.icon /> {status.label}
          </Badge>
        </div>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
          <Plate value={job.vehicle.registration_number} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{vehicleLabel(job.vehicle)}</p>
            <p className="truncate text-xs text-muted-foreground">
              {job.customer.name} · {formatPhone(job.customer.phone)}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" asChild aria-label="Open customer">
            <Link to={`/customers/${job.customer.id}`} onClick={onClose}>
              <ArrowUpRight />
            </Link>
          </Button>
        </div>
      </SheetHeader>

      <SheetBody className="space-y-5">
        <dl className="grid grid-cols-2 gap-3">
          <Stat icon={<CalendarDays />} label="Date" value={formatDate(job.date)} />
          <Stat icon={<Gauge />} label="Odometer" value={formatKm(job.km)} />
          <Stat
            icon={<IndianRupee />}
            label={job.status === 'completed' ? 'Billed' : 'Estimate'}
            value={job.amount ? formatINR(job.amount) : '—'}
          />
          <Stat icon={<UserRound />} label="Opened by" value={job.created_by_name} />
        </dl>

        {job.cycle && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-violet-200 bg-violet-50/70 px-3.5 py-3 text-sm dark:border-violet-500/20 dark:bg-violet-500/10">
            <Link2 className="size-4 shrink-0 text-violet-600 dark:text-violet-300" />
            <span>
              Linked to a follow-up. {job.service_type === 'periodic' ? 'Completing it closes that cycle and schedules the next service.' : 'Repair only: the service stays due.'}
            </span>
          </div>
        )}

        {editable ? (
          <div className="space-y-4">
            <Field label="Customer says" error={errors.complaint}>
              <Textarea value={form.complaint} rows={2} onChange={(e) => setForm({ ...form, complaint: e.target.value })} />
            </Field>
            <Field label="Work done" optional>
              <Textarea value={form.work_done} rows={3} onChange={(e) => setForm({ ...form, work_done: e.target.value })} placeholder="What was done so far" />
            </Field>
            <Field label="Parts" optional>
              <Textarea value={form.parts_notes} rows={2} onChange={(e) => setForm({ ...form, parts_notes: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Odometer (km)" error={errors.km}>
                <Input inputMode="numeric" value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value })} />
              </Field>
              <Field label="Estimate (₹)" error={errors.amount}>
                <Input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </Field>
            </div>
            {dirty && (
              <Button variant="secondary" onClick={() => save()} loading={update.isPending && !update.variables?.payload.status}>
                Save changes
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <ReadOnly label="Customer says" value={job.complaint} />
            <ReadOnly label="Work done" value={job.work_done} />
            <ReadOnly label="Parts" value={job.parts_notes} />
            {job.completed_at && (
              <p className="text-sm text-muted-foreground">Completed {formatWhen(job.completed_at)}.</p>
            )}
          </div>
        )}
      </SheetBody>

      {editable && (
        <SheetFooter className="flex-wrap">
          <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setCancelOpen(true)}>
            <CircleX /> Cancel job
          </Button>
          <div className="ml-auto flex gap-2">
            {job.status === 'open' && (
              <Button variant="secondary" onClick={() => save({ status: 'in_progress' }, `${job.number}: work started`)} loading={update.isPending && update.variables?.payload.status === 'in_progress'}>
                <Play /> Start work
              </Button>
            )}
            <Button variant="call" onClick={() => setCompleteOpen(true)}>
              <CircleCheck /> Complete
            </Button>
          </div>
        </SheetFooter>
      )}

      <CompleteJobDialog job={job} open={completeOpen} onOpenChange={setCompleteOpen} />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        destructive
        title={`Cancel ${job.number}?`}
        description={
          job.cycle
            ? 'The customer goes back on the follow-up list so someone can call them again.'
            : 'The job card is kept for history but marked cancelled.'
        }
        confirmLabel="Cancel job"
        onConfirm={() => save({ status: 'cancelled' }, `${job.number} cancelled`)}
      />
    </div>
  )
}

function toForm(job: JobCard) {
  return {
    complaint: job.complaint,
    work_done: job.work_done,
    parts_notes: job.parts_notes,
    km: job.km === null ? '' : String(job.km),
    amount: job.amount ? String(Number(job.amount)) : '',
  }
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 truncate text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 whitespace-pre-line text-sm">{value || '—'}</p>
    </div>
  )
}
