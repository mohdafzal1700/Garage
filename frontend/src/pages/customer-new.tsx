import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, ArrowRight, CalendarCheck, CarFront, Check, ShieldCheck, TriangleExclamationPoint, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/input'
import { useListIds } from '@/features/customers/use-list-ids'
import { IntervalStepper, MakeModelLists } from '@/features/customers/vehicle-fields'
import { ApiError, errorMessage } from '@/lib/api/client'
import { addMonthsISO, diffDays, todayISO } from '@/lib/dates'
import { formatDate, formatPhone, isValidPhone, normalizePhone } from '@/lib/format'
import { formatReg, isValidReg, normalizeReg } from '@/lib/vehicle'
import { useSettings } from '@/queries/admin'
import { useCreateCustomer, useDuplicateCheck } from '@/queries/operations'

const schema = z.object({
  phone: z.string().refine(isValidPhone, 'Enter a 10-digit mobile number'),
  name: z.string().trim().min(1, 'Name is required').max(80, 'Keep it under 80 characters'),
  registration_number: z.string().refine(isValidReg, 'Enter a number like KL 07 BX 4521'),
  make: z.string().trim().min(1, 'Make is required'),
  model: z.string().trim(),
  last_service_date: z.string(),
  interval_months: z.number().int().min(1).max(24),
  next_due_date: z.string(),
  last_km: z.string().regex(/^[\d,\s]*$/, 'Numbers only'),
  permission: z.boolean(),
  permission_note: z.string(),
})
type FormValues = z.infer<typeof schema>

export default function NewCustomerPage() {
  const navigate = useNavigate()
  const settings = useSettings().data
  const create = useCreateCustomer()
  const { makeListId, modelListId } = useListIds()
  const [editDue, setEditDue] = useState(false)
  const [startedAt] = useState(() => Date.now())

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      phone: '',
      name: '',
      registration_number: '',
      make: '',
      model: '',
      last_service_date: todayISO(),
      interval_months: settings?.default_interval_months ?? 6,
      next_due_date: '',
      last_km: '',
      permission: true,
      permission_note: 'Agreed to service reminders at the counter',
    },
  })
  const { register, control, setValue, setError, reset, formState } = form
  const { errors } = formState
  const [phone, reg, make, last, interval, nextDue, permission] = useWatch({
    control,
    name: ['phone', 'registration_number', 'make', 'last_service_date', 'interval_months', 'next_due_date', 'permission'],
  })

  const phoneOk = isValidPhone(phone)
  const regOk = isValidReg(reg)
  const phoneDup = useDuplicateCheck({ phone: normalizePhone(phone) }, phoneOk).data?.customer
  const regDup = useDuplicateCheck({ registration_number: normalizeReg(reg) }, regOk).data?.vehicle
  const computedDue = addMonthsISO(last || todayISO(), interval)
  const due = editDue && nextDue ? nextDue : computedDue

  const submit = (addAnother: boolean) =>
    form.handleSubmit((v) => {
      create.mutate(
        {
          name: v.name,
          phone: normalizePhone(v.phone),
          contact_permission_note: v.permission ? v.permission_note : 'Permission not recorded',
          vehicles: [
            {
              registration_number: normalizeReg(v.registration_number),
              make: v.make,
              model: v.model,
              last_service_date: v.last_service_date || null,
              interval_months: v.interval_months,
              next_due_date: editDue && v.next_due_date ? v.next_due_date : null,
              last_km: v.last_km ? Number(v.last_km.replace(/[,\s]/g, '')) : null,
            },
          ],
        },
        {
          onSuccess: (customer) => {
            const secs = Math.round((Date.now() - startedAt) / 1000)
            toast.success(`${customer.name} added`, {
              description: `Next service due ${formatDate(customer.vehicles[0]?.schedule.next_due_date)}${secs < 120 ? ` · saved in ${secs}s` : ''}`,
            })
            if (addAnother) {
              reset({ ...form.getValues(), phone: '', name: '', registration_number: '', model: '', last_km: '' })
              setEditDue(false)
            } else navigate(`/customers/${customer.id}`)
          },
          onError: (err) => {
            if (err instanceof ApiError) {
              for (const [field, message] of Object.entries(err.fieldErrors)) {
                const key = field.replace(/^vehicles\.0\./, '') as keyof FormValues
                setError(key in schema.shape ? key : 'name', { message })
              }
              if (!Object.keys(err.fieldErrors).length) toast.error(err.message)
            } else toast.error(errorMessage(err))
          },
        },
      )
    })()

  return (
    <div>
      <Link to="/customers" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Customers
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Add customer & vehicle</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">One short form. Phone first, so we can spot existing customers.</p>

      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(false)
        }}
        noValidate
      >
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Section icon={<UserRound />} title="Customer">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Mobile number" htmlFor="phone" error={errors.phone?.message} hint={phoneOk ? formatPhone(phone) : undefined}>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="98470 12345"
                  autoFocus
                  aria-invalid={!!errors.phone}
                  {...register('phone')}
                />
              </Field>
              <Field label="Name" htmlFor="name" error={errors.name?.message}>
                <Input id="name" placeholder="Customer name" autoCapitalize="words" aria-invalid={!!errors.name} {...register('name')} />
              </Field>
            </div>
            {phoneDup && (
              <Callout>
                <b>{phoneDup.name}</b> already uses this number ({phoneDup.vehicles.length} vehicle
                {phoneDup.vehicles.length === 1 ? '' : 's'}).{' '}
                <Link to={`/customers/${phoneDup.id}?addVehicle=1`} className="font-semibold text-primary hover:underline">
                  Add this vehicle to {phoneDup.name.split(' ')[0]} instead
                </Link>
              </Callout>
            )}
          </Section>

          <Section icon={<CarFront />} title="Vehicle">
            <MakeModelLists make={make} type={settings?.type ?? 'car'} makeListId={makeListId} modelListId={modelListId} />
            <Field label="Vehicle number" htmlFor="reg" error={errors.registration_number?.message}>
              <Input
                id="reg"
                placeholder="KL 07 BX 4521"
                autoCapitalize="characters"
                autoComplete="off"
                className="font-mono uppercase tracking-wide"
                aria-invalid={!!errors.registration_number}
                {...register('registration_number', {
                  onBlur: (e) => isValidReg(e.target.value) && setValue('registration_number', formatReg(e.target.value)),
                })}
              />
            </Field>
            {regDup && (
              <Callout>
                {formatReg(regDup.registration_number)} is already registered to{' '}
                <Link to={`/customers/${regDup.customer.id}`} className="font-semibold text-primary hover:underline">
                  {regDup.customer.name}
                </Link>
                .
              </Callout>
            )}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Make" htmlFor="make" error={errors.make?.message}>
                <Input id="make" list={makeListId} placeholder="Maruti Suzuki" autoComplete="off" aria-invalid={!!errors.make} {...register('make')} />
              </Field>
              <Field label="Model" htmlFor="model" optional>
                <Input id="model" list={modelListId} placeholder="Swift" autoComplete="off" {...register('model')} />
              </Field>
            </div>
          </Section>

          <Section icon={<CalendarCheck />} title="Service schedule">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Last service" htmlFor="last" error={errors.last_service_date?.message}>
                <Input id="last" type="date" max={todayISO()} {...register('last_service_date')} />
              </Field>
              <Field label="Service every">
                <Controller
                  control={control}
                  name="interval_months"
                  render={({ field }) => <IntervalStepper value={field.value} onChange={field.onChange} />}
                />
              </Field>
              <Field label="Odometer" htmlFor="km" optional error={errors.last_km?.message}>
                <Input id="km" inputMode="numeric" placeholder="km" {...register('last_km')} />
              </Field>
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-primary-soft/60 px-4 py-3">
              <CalendarCheck className="size-5 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Next service due {formatDate(due)}</p>
                <p className="text-xs text-muted-foreground">
                  {diffDays(due, todayISO()) >= 0
                    ? `Shows on Today ${settings?.today_window_days ?? 7} days before it is due.`
                    : 'Already due: it will appear on Today straight away.'}
                </p>
              </div>
              {editDue ? (
                <Input type="date" className="h-9 w-auto" {...register('next_due_date')} />
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setValue('next_due_date', computedDue)
                    setEditDue(true)
                  }}
                >
                  Change
                </Button>
              )}
            </div>
          </Section>

          <Section icon={<ShieldCheck />} title="Contact permission">
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-0.5 size-4.5 accent-[var(--primary)]" {...register('permission')} />
              <span className="text-sm">
                Customer agreed to service reminders by call or WhatsApp
                <span className="block text-xs text-muted-foreground">We record how permission was given (DPDP).</span>
              </span>
            </label>
            {permission && <Input placeholder="How was permission given?" {...register('permission_note')} />}
          </Section>

        </div>

        <div className="sticky bottom-20 z-10 flex gap-2 rounded-2xl border border-white/70 glass-bar p-2 shadow-pop sm:justify-end sm:p-3 lg:bottom-4">
          <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => void submit(true)} disabled={create.isPending}>
            <Check /> <span className="sm:hidden">Save + new</span>
            <span className="hidden sm:inline">Save & add another</span>
          </Button>
          <Button type="submit" className="flex-1 sm:flex-none" loading={create.isPending}>
            Save customer <ArrowRight />
          </Button>
        </div>
      </form>
    </div>
  )
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="space-y-4 p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold [&_svg]:size-4 [&_svg]:text-primary">
        {icon}
        {title}
      </h2>
      {children}
    </Card>
  )
}

function Callout({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm dark:border-amber-500/20 dark:bg-amber-500/10">
      <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <p>{children}</p>
    </div>
  )
}
