import { formatDate } from './format'
import { formatReg, vehicleLabel } from './vehicle'

export const TEMPLATE_PLACEHOLDERS = [
  { key: 'customer', label: 'Customer name', sample: 'Anil' },
  { key: 'vehicle', label: 'Vehicle', sample: 'Maruti Swift' },
  { key: 'reg_no', label: 'Vehicle number', sample: 'KL 07 BX 4521' },
  { key: 'due_date', label: 'Due date', sample: '2 Dec 2026' },
  { key: 'garage', label: 'Garage name', sample: 'Demo Auto Works' },
  { key: 'garage_phone', label: 'Garage phone', sample: '+91 98470 00000' },
] as const

export type PlaceholderKey = (typeof TEMPLATE_PLACEHOLDERS)[number]['key']

export const DEFAULT_TEMPLATE_EN =
  'Hello {customer}, this is {garage}. Your {vehicle} ({reg_no}) is due for service on {due_date}. ' +
  'Reply with a convenient day and we will book a slot for you. Call us: {garage_phone}'

// Please have a native speaker review before using with customers.
export const DEFAULT_TEMPLATE_ML =
  'നമസ്കാരം {customer}, {garage}-ൽ നിന്നാണ്. നിങ്ങളുടെ {vehicle} ({reg_no}) സർവീസ് {due_date}-ന് ചെയ്യേണ്ടതാണ്. ' +
  'സൗകര്യപ്രദമായ ദിവസം അറിയിച്ചാൽ ബുക്ക് ചെയ്യാം. വിളിക്കൂ: {garage_phone}'

export interface MessageContext {
  customerName: string
  vehicle?: { make: string; model: string; registration_number: string } | null
  dueDate?: string | null
  garageName: string
  garagePhone: string
}

export function renderTemplate(template: string, ctx: MessageContext): string {
  const firstName = ctx.customerName.trim().split(/\s+/)[0] ?? ctx.customerName
  const values: Record<PlaceholderKey, string> = {
    customer: firstName,
    vehicle: ctx.vehicle ? vehicleLabel(ctx.vehicle) : 'vehicle',
    reg_no: ctx.vehicle ? formatReg(ctx.vehicle.registration_number) : '',
    due_date: ctx.dueDate ? formatDate(ctx.dueDate, 'd MMM yyyy') : 'soon',
    garage: ctx.garageName,
    garage_phone: ctx.garagePhone,
  }
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? values[key as PlaceholderKey] : match,
  )
}

export function renderSample(template: string, overrides: Partial<Record<PlaceholderKey, string>> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const override = overrides[key as PlaceholderKey]
    if (override !== undefined) return override
    const p = TEMPLATE_PLACEHOLDERS.find((x) => x.key === key)
    return p ? p.sample : match
  })
}
