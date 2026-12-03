import { ChevronDown, Link2, Play, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { VehicleSearchResult } from '@/lib/api/types'
import { todayISO } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { SERVICE_TYPE_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { useCreateJobCard } from '@/queries/operations'
import { VehiclePicker } from './vehicle-picker'

const COMPLAINTS = ['General service', 'Oil change', 'Brake noise', 'AC not cooling', 'Battery', 'Wheel alignment']

interface FormValues {
  service_type: 'periodic' | 'repair'
  status: 'open' | 'in_progress'
  date: string
  km: string
  complaint: string
  work_done: string
  parts_notes: string
  amount: string
  link_cycle: boolean
}

export function NewJobCardSheet({
  open,
  onOpenChange,
  preset,
  nonce,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  preset: VehicleSearchResult | null
  nonce: number
  onCreated: (id: number) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <NewJobCardForm key={nonce} preset={preset} onDone={() => onOpenChange(false)} onCreated={onCreated} />
      </SheetContent>
    </Sheet>
  )
}

function NewJobCardForm({
  preset,
  onDone,
  onCreated,
}: {
  preset: VehicleSearchResult | null
  onDone: () => void
  onCreated: (id: number) => void
}) {
  const [vehicle, setVehicle] = useState<VehicleSearchResult | null>(preset)
  const [vehicleError, setVehicleError] = useState<string>()
  const [more, setMore] = useState(false)
  const create = useCreateJobCard()
  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      service_type: 'periodic',
      status: 'open',
      date: todayISO(),
      km: '',
      complaint: '',
      work_done: '',
      parts_notes: '',
      amount: '',
      link_cycle: true,
    },
  })
  const serviceType = useWatch({ control, name: 'service_type' })
  const linkable = !!vehicle?.open_cycle && vehicle.open_cycle.status !== 'in_service'

  const onSubmit = handleSubmit((values) => {
    if (!vehicle) {
      setVehicleError('Choose the vehicle that came in.')
      return
    }
    create.mutate(
      {
        vehicle: vehicle.id,
        service_type: values.service_type,
        status: values.status,
        date: values.date,
        km: values.km ? Number(values.km.replace(/[,\s]/g, '')) : null,
        complaint: values.complaint,
        work_done: values.work_done,
        parts_notes: values.parts_notes,
        amount: values.amount ? values.amount.replace(/,/g, '') : null,
        link_cycle: linkable && values.link_cycle,
      },
      {
        onSuccess: (job) => {
          toast.success(`${job.number} opened`, {
            description: job.cycle ? 'Linked to the follow-up: counts as “came in”.' : `${job.vehicle.make} ${job.vehicle.model}`,
          })
          onDone()
          onCreated(job.id)
        },
        onError: (err) => {
          if (err instanceof ApiError) {
            for (const [field, message] of Object.entries(err.fieldErrors)) {
              if (field === 'vehicle') setVehicleError(message)
              else setError(field as keyof FormValues, { message })
            }
            if (!Object.keys(err.fieldErrors).length) toast.error(err.message)
          } else toast.error(errorMessage(err))
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader title="New job card" description="Open a job when the vehicle arrives." />
      <SheetBody className="space-y-5">
        <Field label="Vehicle">
          <VehiclePicker
            value={vehicle}
            onChange={(v) => {
              setVehicle(v)
              setVehicleError(undefined)
              if (v?.open_cycle?.status === 'booked') setValue('service_type', 'periodic')
            }}
            error={vehicleError}
          />
        </Field>

        {vehicle && linkable && vehicle.open_cycle && (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50/70 p-3.5 dark:border-violet-500/20 dark:bg-violet-500/10">
            <Link2 className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-300" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">Link to the open follow-up</p>
              <p className="text-muted-foreground">
                {vehicle.open_cycle.status === 'booked' && vehicle.open_cycle.booked_date
                  ? `Booked for ${formatDay(vehicle.open_cycle.booked_date)}.`
                  : `Service due ${formatDay(vehicle.open_cycle.due_date)}.`}{' '}
                The visit counts as “came in” on the report.
              </p>
            </div>
            <Controller
              control={control}
              name="link_cycle"
              render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
            />
          </label>
        )}

        <Field label="Service type" hint={SERVICE_TYPE_META[serviceType].hint}>
          <Controller
            control={control}
            name="service_type"
            render={({ field }) => (
              <Segmented
                value={field.value}
                onChange={field.onChange}
                stretch
                options={[
                  { value: 'periodic', label: 'Periodic service' },
                  { value: 'repair', label: 'Repair only' },
                ]}
              />
            )}
          />
        </Field>

        <Field label="Customer says" error={errors.complaint?.message}>
          <Textarea
            {...register('complaint', { validate: (v) => v.trim().length > 0 || 'Write what the customer needs' })}
            rows={2}
            placeholder="e.g. General service, brake noise"
            aria-invalid={!!errors.complaint}
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {COMPLAINTS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  const current = getValues('complaint').trim()
                  setValue('complaint', current ? `${current}, ${c.toLowerCase()}` : c, { shouldValidate: true })
                }}
                className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground"
              >
                + {c}
              </button>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" error={errors.date?.message}>
            <Input type="date" max={todayISO()} {...register('date', { required: 'Pick a date' })} />
          </Field>
          <Field label="Odometer" optional error={errors.km?.message}>
            <Input
              inputMode="numeric"
              placeholder="km"
              {...register('km', { pattern: { value: /^[\d,\s]*$/, message: 'Numbers only' } })}
              aria-invalid={!!errors.km}
            />
          </Field>
        </div>

        <button
          type="button"
          onClick={() => setMore((m) => !m)}
          className="flex w-full items-center justify-between rounded-xl px-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Work, parts and estimate
          <ChevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} />
        </button>
        {more && (
          <div className="space-y-4">
            <Field label="Work done" optional>
              <Textarea {...register('work_done')} rows={2} placeholder="Fill in as the work progresses" />
            </Field>
            <Field label="Parts" optional hint="Free text, no inventory.">
              <Textarea {...register('parts_notes')} rows={2} placeholder="Engine oil 3.5 L, oil filter" />
            </Field>
            <Field label="Estimate (₹)" optional error={errors.amount?.message}>
              <Input
                inputMode="decimal"
                placeholder="0"
                {...register('amount', { pattern: { value: /^[\d,]*(\.\d{0,2})?$/, message: 'Enter a valid amount' } })}
                aria-invalid={!!errors.amount}
              />
            </Field>
          </div>
        )}

        <Field label="Start as">
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Segmented
                value={field.value}
                onChange={field.onChange}
                stretch
                options={[
                  { value: 'open', label: 'Waiting', icon: <Wrench /> },
                  { value: 'in_progress', label: 'Start work now', icon: <Play /> },
                ]}
              />
            )}
          />
        </Field>
      </SheetBody>
      <SheetFooter>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending} className="flex-1">
          Open job card
        </Button>
      </SheetFooter>
    </form>
  )
}
