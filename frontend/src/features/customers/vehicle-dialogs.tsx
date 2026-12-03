import { CalendarClock, CarFront, UserRoundPen } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { CustomerDetail, Vehicle } from '@/lib/api/types'
import { addMonthsISO, todayISO } from '@/lib/dates'
import { formatDate, isValidPhone, normalizePhone } from '@/lib/format'
import { formatReg, isValidReg, normalizeReg } from '@/lib/vehicle'
import { useSettings } from '@/queries/admin'
import { useAddVehicle, useUpdateCustomer, useUpdateSchedule } from '@/queries/operations'
import { useListIds } from './use-list-ids'
import { IntervalStepper, MakeModelLists } from './vehicle-fields'

const iconBox = 'grid size-10 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary [&_svg]:size-5'

function useFieldErrors() {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const onError = (err: unknown) => {
    if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
    else toast.error(errorMessage(err))
  }
  return { errors, setErrors, onError }
}

/* ------------------------------------------------------------- add vehicle */

export function AddVehicleDialog({
  customer,
  open,
  onOpenChange,
}: {
  customer: CustomerDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open && <AddVehicleForm customer={customer} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  )
}

function AddVehicleForm({ customer, onDone }: { customer: CustomerDetail; onDone: () => void }) {
  const settings = useSettings().data
  const add = useAddVehicle()
  const { makeListId, modelListId } = useListIds()
  const { errors, setErrors, onError } = useFieldErrors()
  const [v, setV] = useState({
    registration_number: '',
    make: '',
    model: '',
    last_service_date: todayISO(),
    interval_months: settings?.default_interval_months ?? 6,
    last_km: '',
  })

  const submit = () => {
    const e: Record<string, string> = {}
    if (!isValidReg(v.registration_number)) e.registration_number = 'Enter a number like KL 07 BX 4521'
    if (!v.make.trim()) e.make = 'Make is required'
    setErrors(e)
    if (Object.keys(e).length) return
    add.mutate(
      {
        customer: customer.id,
        registration_number: normalizeReg(v.registration_number),
        make: v.make.trim(),
        model: v.model.trim(),
        last_service_date: v.last_service_date || null,
        interval_months: v.interval_months,
        last_km: v.last_km ? Number(v.last_km.replace(/[,\s]/g, '')) : null,
      },
      {
        onSuccess: (vehicle) => {
          toast.success(`${formatReg(vehicle.registration_number)} added`, {
            description: `Next service due ${formatDate(vehicle.schedule.next_due_date)}`,
          })
          onDone()
        },
        onError,
      },
    )
  }

  return (
    <>
      <DialogHeader icon={<span className={iconBox}><CarFront /></span>} title="Add vehicle" description={`For ${customer.name}`} />
      <DialogBody className="space-y-4">
        <MakeModelLists make={v.make} type={settings?.type ?? 'car'} makeListId={makeListId} modelListId={modelListId} />
        <Field label="Vehicle number" error={errors.registration_number}>
          <Input
            value={v.registration_number}
            onChange={(e) => setV({ ...v, registration_number: e.target.value })}
            onBlur={() => isValidReg(v.registration_number) && setV({ ...v, registration_number: formatReg(v.registration_number) })}
            placeholder="KL 07 BX 4521"
            className="font-mono uppercase"
            autoFocus
            aria-invalid={!!errors.registration_number}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Make" error={errors.make}>
            <Input list={makeListId} value={v.make} onChange={(e) => setV({ ...v, make: e.target.value })} aria-invalid={!!errors.make} />
          </Field>
          <Field label="Model" optional>
            <Input list={modelListId} value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Last service" error={errors.last_service_date}>
            <Input type="date" max={todayISO()} value={v.last_service_date} onChange={(e) => setV({ ...v, last_service_date: e.target.value })} />
          </Field>
          <Field label="Odometer" optional error={errors.last_km}>
            <Input inputMode="numeric" value={v.last_km} onChange={(e) => setV({ ...v, last_km: e.target.value })} placeholder="km" />
          </Field>
        </div>
        <Field label="Service every" hint={`Next due ${formatDate(addMonthsISO(v.last_service_date || todayISO(), v.interval_months))}`}>
          <IntervalStepper value={v.interval_months} onChange={(n) => setV({ ...v, interval_months: n })} />
        </Field>
      </DialogBody>
      <DialogFooter className="mt-2">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button onClick={submit} loading={add.isPending}>Add vehicle</Button>
      </DialogFooter>
    </>
  )
}

/* ---------------------------------------------------------------- schedule */

export function ScheduleDialog({ vehicle, open, onOpenChange }: { vehicle: Vehicle; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">{open && <ScheduleForm vehicle={vehicle} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  )
}

function ScheduleForm({ vehicle, onDone }: { vehicle: Vehicle; onDone: () => void }) {
  const update = useUpdateSchedule()
  const { errors, onError } = useFieldErrors()
  const active = vehicle.current_cycle && vehicle.current_cycle.status !== 'closed'
  const [interval, setIntervalMonths] = useState(vehicle.schedule.interval_months)
  const [due, setDue] = useState(
    (active ? vehicle.current_cycle?.due_date : null) ??
      (vehicle.schedule.last_service_date ? addMonthsISO(vehicle.schedule.last_service_date, interval) : todayISO()),
  )
  const canMoveDue = !active || vehicle.current_cycle?.status === 'open'
  const startsNew = !active

  const submit = () =>
    update.mutate(
      {
        id: vehicle.schedule.id,
        payload: { interval_months: interval, ...(canMoveDue ? { next_due_date: due < todayISO() ? todayISO() : due } : {}) },
      },
      {
        onSuccess: () => {
          toast.success(startsNew ? 'Reminder started' : 'Schedule updated', { description: `Due ${formatDate(due)}` })
          onDone()
        },
        onError,
      },
    )

  return (
    <>
      <DialogHeader
        icon={<span className={iconBox}><CalendarClock /></span>}
        title={startsNew ? 'Start a new reminder' : 'Service schedule'}
        description={`${formatReg(vehicle.registration_number)} · ${vehicle.make} ${vehicle.model}`}
      />
      <DialogBody className="space-y-4">
        <Field label="Service every" error={errors.interval_months}>
          <IntervalStepper value={interval} onChange={setIntervalMonths} />
        </Field>
        {canMoveDue ? (
          <Field label="Next due date" error={errors.next_due_date} hint="The vehicle appears on Today when this date is near.">
            <Input type="date" min={todayISO()} value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        ) : (
          <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm text-muted-foreground">
            This vehicle is booked or in the workshop, so its due date can't move right now.
          </p>
        )}
      </DialogBody>
      <DialogFooter className="mt-2">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button onClick={submit} loading={update.isPending}>Save</Button>
      </DialogFooter>
    </>
  )
}

/* ---------------------------------------------------------- edit customer */

export function EditCustomerDialog({
  customer,
  open,
  onOpenChange,
}: {
  customer: CustomerDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">{open && <EditCustomerForm customer={customer} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  )
}

function EditCustomerForm({ customer, onDone }: { customer: CustomerDetail; onDone: () => void }) {
  const update = useUpdateCustomer(customer.id)
  const { errors, setErrors, onError } = useFieldErrors()
  const [name, setName] = useState(customer.name)
  const [phone, setPhone] = useState(customer.phone)
  const [note, setNote] = useState(customer.contact_permission_note)

  const submit = () => {
    const e: Record<string, string> = {}
    if (!name.trim()) e.name = 'Name is required'
    if (!isValidPhone(phone)) e.phone = 'Enter a 10-digit mobile number'
    setErrors(e)
    if (Object.keys(e).length) return
    update.mutate(
      { name: name.trim(), phone: normalizePhone(phone), contact_permission_note: note },
      {
        onSuccess: () => {
          toast.success('Customer updated')
          onDone()
        },
        onError,
      },
    )
  }

  return (
    <>
      <DialogHeader icon={<span className={iconBox}><UserRoundPen /></span>} title="Edit customer" />
      <DialogBody className="space-y-4">
        <Field label="Name" error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
        </Field>
        <Field label="Mobile number" error={errors.phone}>
          <Input type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} />
        </Field>
        <Field label="Contact permission note" hint="How the customer agreed to reminders.">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter className="mt-2">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button onClick={submit} loading={update.isPending}>Save</Button>
      </DialogFooter>
    </>
  )
}
