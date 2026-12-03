import { Download, RotateCcw, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { IntervalStepper } from '@/features/customers/vehicle-fields'
import { ApiError, IS_DEMO, errorMessage } from '@/lib/api/client'
import { api } from '@/lib/api/endpoints'
import type { BusinessSettings, GarageType } from '@/lib/api/types'
import { saveBlob } from '@/lib/download'
import { formatPhone } from '@/lib/format'
import { useResetDemo, useUpdateSettings } from '@/queries/admin'

function useSave() {
  const update = useUpdateSettings()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = (payload: Partial<BusinessSettings>, message = 'Settings saved') =>
    update.mutate(payload, {
      onSuccess: () => {
        setErrors({})
        toast.success(message)
      },
      onError: (err) => {
        if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
        else toast.error(errorMessage(err))
      },
    })
  return { save, errors, pending: update.isPending }
}

export function GarageTab({ settings }: { settings: BusinessSettings }) {
  const { save, errors, pending } = useSave()
  const [form, setForm] = useState({
    name: settings.name,
    type: settings.type,
    phone: settings.phone,
    address: settings.address,
  })
  return (
    <Card>
      <CardHeader title="Garage details" description="Shown to staff and used in WhatsApp messages." />
      <CardContent className="space-y-4">
        <Field label="Garage name" error={errors.name}>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="We service" hint="Start with one type. Make and model suggestions follow this.">
          <Segmented<GarageType>
            value={form.type}
            onChange={(type) => setForm({ ...form, type })}
            options={[
              { value: 'car', label: 'Cars' },
              { value: 'two_wheeler', label: 'Two-wheelers' },
            ]}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Garage phone" error={errors.phone} hint={formatPhone(form.phone)}>
            <Input type="tel" inputMode="numeric" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Address" optional>
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button onClick={() => save(form)} loading={pending}>
            Save changes
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

const RULES = [
  ['A vehicle becomes due', 'It appears on Today a few days before its due date.'],
  ['Only a saved result counts', 'Tapping Call or WhatsApp alone is not counted as contact.'],
  ['Call later & No answer', 'Need a next date: the customer comes back on that day.'],
  ['Not due yet', 'Moves the due date forward.'],
  ['Booked', 'Stores the visit date. A missed booking returns to the list.'],
  ['Vehicle arrives', 'Open a job card: it links to the follow-up and counts as “came in”.'],
  ['Periodic service completed', 'Closes the cycle and proposes the next due date. Repair-only jobs don’t reset it.'],
  ['Went elsewhere', 'Closes the cycle with a reason.'],
]

export function RulesTab({ settings }: { settings: BusinessSettings }) {
  const { save, errors, pending } = useSave()
  const [interval, setIntervalMonths] = useState(settings.default_interval_months)
  const [windowDays, setWindowDays] = useState(settings.today_window_days)
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Follow-up defaults" description="Used for new vehicles and for the Today list." />
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Default service interval" error={errors.default_interval_months} hint="Editable per vehicle.">
              <IntervalStepper value={interval} onChange={setIntervalMonths} />
            </Field>
            <Field label="Show on Today before due" error={errors.today_window_days} hint="How many days ahead “Due soon” looks.">
              <div className="flex h-11 items-center gap-3">
                <input
                  type="range"
                  min={1}
                  max={30}
                  value={windowDays}
                  onChange={(e) => setWindowDays(Number(e.target.value))}
                  className="flex-1 accent-[var(--primary)]"
                  aria-label="Days ahead"
                />
                <span className="w-16 text-right text-sm font-semibold tabular-nums">{windowDays} days</span>
              </div>
            </Field>
          </div>
          <div className="flex justify-end">
            <Button
              onClick={() => save({ default_interval_months: interval, today_window_days: windowDays })}
              loading={pending}
            >
              Save defaults
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="How follow-up works" description="The rules the app applies for every service cycle." />
        <CardContent>
          <ol className="space-y-3">
            {RULES.map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-foreground">
                  {i + 1}
                </span>
                <p className="text-sm">
                  <b className="font-semibold">{title}.</b> <span className="text-muted-foreground">{text}</span>
                </p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  )
}

export function PrivacyTab() {
  const reset = useResetDemo()
  const exportAll = async () => {
    try {
      saveBlob(await api.customers.exportAll(), 'customers.csv')
      toast.success('Customer list exported')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Your data" description="The garage owns its customer data. Export it at any time." />
        <CardContent className="space-y-4">
          <Button variant="secondary" onClick={exportAll}>
            <Download /> Export all customers (CSV)
          </Button>
          <ul className="space-y-2.5 text-sm">
            {[
              'Record how each customer gave permission to be contacted.',
              '“Do not contact” blocks calls and messages and removes them from lists.',
              'Export or delete a single customer from their page when they ask.',
              'Staff can’t see reports or settings.',
            ].map((t) => (
              <li key={t} className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span className="text-muted-foreground">{t}</span>
              </li>
            ))}
          </ul>
          <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-xs text-muted-foreground">
            Get current advice on India's DPDP Act and on telecom and WhatsApp rules before using real customer data. This is not
            legal advice.
          </p>
        </CardContent>
      </Card>
      {IS_DEMO && (
        <Card>
          <CardHeader title="Demo data" description="Everything you change is stored in this browser only." />
          <CardContent>
            <Button
              variant="destructive-soft"
              loading={reset.isPending}
              onClick={() => reset.mutate(undefined, { onSuccess: () => toast.success('Demo data reset') })}
            >
              <RotateCcw /> Reset demo data
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
