/** Excel/CSV import: template → preview (row errors, duplicate warnings) → commit. */
import type { ImportResult, ImportRow, ImportRowData } from '@/lib/api/types'
import { addMonthsISO, isValidISODate, toISODate } from '@/lib/dates'
import { isValidPhone, normalizePhone } from '@/lib/format'
import { formatReg, isValidReg, normalizeReg } from '@/lib/vehicle'
import { nextId } from './db'
import { badRequest, createVehicle } from './rules'
import type { Db, DbBusiness, DbCustomer, DbImport } from './schema'

export const TEMPLATE_HEADERS = [
  'name',
  'phone',
  'vehicle_number',
  'make',
  'model',
  'last_service_date',
  'interval_months',
  'last_km',
]

export function templateCsv() {
  return [
    TEMPLATE_HEADERS.join(','),
    'Example Customer,9876543210,KL 07 AB 1234,Maruti Suzuki,Swift,2026-05-20,6,42000',
    'Second Example,9123456780,KL 41 CD 5678,Hyundai,Creta,15/04/2026,6,',
  ].join('\r\n')
}

/** RFC 4180-ish parser: quotes, escaped quotes, CRLF, BOM, comma or semicolon. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.split(/\r?\n/, 1)[0] ?? ''
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const ALIASES: Record<keyof ImportRowData, string[]> = {
  name: ['name', 'customer', 'customer name', 'full name'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'contact', 'contact number'],
  registration_number: [
    'vehicle number', 'registration number', 'reg no', 'reg number', 'vehicle no', 'number plate', 'registration',
  ],
  make: ['make', 'brand', 'manufacturer', 'company'],
  model: ['model', 'vehicle model'],
  last_service_date: ['last service date', 'last service', 'service date', 'last serviced'],
  interval_months: ['interval months', 'interval', 'service interval', 'interval in months'],
  last_km: ['last km', 'km', 'kms', 'kilometres', 'kilometers', 'odometer'],
}

const clean = (h: string) => h.toLowerCase().replace(/[_\-.()]/g, ' ').replace(/\s+/g, ' ').trim()

/** Accepts 2026-05-20, 20/05/2026, 20-05-2026 and 20.05.2026 (Indian day-first). */
function parseDate(value: string): string | null {
  const v = value.trim()
  if (isValidISODate(v)) return v
  const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (!m) return null
  const year = (m[3] ?? '').length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  const iso = toISODate(new Date(year, Number(m[2]) - 1, Number(m[1])))
  const [, mo, d] = iso.split('-').map(Number)
  return mo === Number(m[2]) && d === Number(m[1]) ? iso : null
}

export function previewImport(db: Db, business: DbBusiness, fileName: string, text: string, today: string): DbImport {
  const table = parseCsv(text)
  if (table.length < 2) throw badRequest({ file: ['The file has no data rows.'] })
  const header = (table[0] ?? []).map(clean)
  const index = {} as Record<keyof ImportRowData, number>
  for (const key of Object.keys(ALIASES) as (keyof ImportRowData)[]) {
    index[key] = header.findIndex((h) => ALIASES[key].includes(h))
  }
  const missing = (['name', 'phone', 'registration_number'] as const).filter((k) => index[k] < 0)
  if (missing.length) {
    const labels = missing.map((k) => (k === 'registration_number' ? 'vehicle_number' : k))
    throw badRequest({ file: [`Missing column(s): ${labels.join(', ')}. Download the template to see the expected columns.`] })
  }
  if (table.length > 2001) throw badRequest({ file: ['Import up to 2,000 rows at a time.'] })

  const existingRegs = new Map(
    db.vehicles
      .filter((v) => v.business_id === business.id)
      .map((v) => [v.registration_number, db.customers.find((c) => c.id === v.customer_id)?.name ?? 'another customer']),
  )
  const existingPhones = new Map(
    db.customers.filter((c) => c.business_id === business.id).map((c) => [c.phone, c.name]),
  )
  const seenRegs = new Map<string, number>()
  const seenPhones = new Map<string, { row: number; name: string }>()

  const rows: ImportRow[] = table.slice(1).map((cells, i) => {
    const rowNumber = i + 2
    const get = (k: keyof ImportRowData) => (index[k] >= 0 ? (cells[index[k]] ?? '').trim() : '')
    const data: ImportRowData = {
      name: get('name'),
      phone: get('phone'),
      registration_number: get('registration_number'),
      make: get('make'),
      model: get('model'),
      last_service_date: get('last_service_date'),
      interval_months: get('interval_months'),
      last_km: get('last_km'),
    }
    const errors: ImportRow['errors'] = {}
    const warnings: string[] = []
    let duplicate = false

    if (!data.name) errors.name = 'Name is missing'
    const phone = normalizePhone(data.phone)
    if (!data.phone) errors.phone = 'Phone is missing'
    else if (!isValidPhone(phone)) errors.phone = 'Not a 10-digit mobile number'
    else data.phone = phone

    const reg = normalizeReg(data.registration_number)
    if (!reg) errors.registration_number = 'Vehicle number is missing'
    else if (!isValidReg(reg)) errors.registration_number = 'Not a valid vehicle number'
    else {
      data.registration_number = formatReg(reg)
      if (existingRegs.has(reg)) {
        duplicate = true
        warnings.push(`Already registered to ${existingRegs.get(reg)}`)
      } else if (seenRegs.has(reg)) {
        duplicate = true
        warnings.push(`Same vehicle as row ${seenRegs.get(reg)}`)
      } else seenRegs.set(reg, rowNumber)
    }

    if (data.last_service_date) {
      const iso = parseDate(data.last_service_date)
      if (!iso) errors.last_service_date = 'Use YYYY-MM-DD or DD/MM/YYYY'
      else if (iso > today) errors.last_service_date = 'Date is in the future'
      else data.last_service_date = iso
    }
    if (data.interval_months) {
      const n = Number(data.interval_months)
      if (!Number.isInteger(n) || n < 1 || n > 24) errors.interval_months = 'Use 1 to 24 months'
    }
    if (data.last_km) {
      const n = Number(data.last_km.replace(/,/g, ''))
      if (!Number.isInteger(n) || n < 0) errors.last_km = 'Whole number of km'
      else data.last_km = String(n)
    }

    if (!errors.phone && phone) {
      if (existingPhones.has(phone)) warnings.push(`Will be added to existing customer ${existingPhones.get(phone)}`)
      const seen = seenPhones.get(phone)
      if (seen && seen.name.toLowerCase() !== data.name.toLowerCase()) {
        warnings.push(`Same phone as row ${seen.row} (${seen.name}); vehicles will be grouped`)
      }
      if (!seen) seenPhones.set(phone, { row: rowNumber, name: data.name })
    }

    const status: ImportRow['status'] = Object.keys(errors).length ? 'error' : duplicate ? 'duplicate' : 'ok'
    return { row_number: rowNumber, data, status, errors, warnings }
  })

  const preview: DbImport = {
    id: `imp_${nextId(db)}`,
    business_id: business.id,
    file_name: fileName,
    rows,
    committed: false,
  }
  db.imports = [...db.imports.filter((x) => x.business_id !== business.id || x.committed).slice(-5), preview]
  return preview
}

export function commitImport(db: Db, business: DbBusiness, imp: DbImport, today: string, now: string): ImportResult {
  if (imp.committed) throw badRequest({ non_field_errors: ['This file was already imported.'] })
  const result: ImportResult = { created_customers: 0, created_vehicles: 0, merged: 0, skipped: 0 }
  for (const row of imp.rows) {
    if (row.status !== 'ok') {
      result.skipped++
      continue
    }
    const reg = normalizeReg(row.data.registration_number)
    if (db.vehicles.some((v) => v.business_id === business.id && v.registration_number === reg)) {
      result.skipped++
      continue
    }
    let customer: DbCustomer | undefined = db.customers.find(
      (c) => c.business_id === business.id && c.phone === row.data.phone,
    )
    if (customer) result.merged++
    else {
      customer = {
        id: nextId(db),
        business_id: business.id,
        name: row.data.name,
        phone: row.data.phone,
        do_not_contact: false,
        contact_permission_note: `Imported from ${imp.file_name}. Confirm reminder permission on first call.`,
        created_at: now,
      }
      db.customers.push(customer)
      result.created_customers++
    }
    const interval = Number(row.data.interval_months) || business.settings.default_interval_months
    const last = row.data.last_service_date || null
    // Old records that are already due land straight on the Today list.
    const due = last ? addMonthsISO(last, interval) : today
    createVehicle(
      db,
      customer,
      {
        registration_number: reg,
        make: row.data.make,
        model: row.data.model,
        last_service_date: last,
        interval_months: interval,
        next_due_date: due,
        last_km: row.data.last_km ? Number(row.data.last_km) : null,
      },
      now,
    )
    result.created_vehicles++
  }
  imp.committed = true
  return result
}

/** Demo-only sample file with a realistic mix of good rows, errors and duplicates. */
export function sampleCsv(db: Db, business: DbBusiness) {
  const existing = db.vehicles.find((v) => v.business_id === business.id)
  const existingCustomer = db.customers.find((c) => c.business_id === business.id && !c.do_not_contact)
  const rows = [
    TEMPLATE_HEADERS.join(','),
    'Binoy Thomas,9895001122,KL 07 CQ 2201,Maruti Suzuki,Baleno,2026-04-12,6,38500',
    'Shabna Ashraf,9746002233,KL 41 F 7310,Hyundai,i20,02/05/2026,6,51200',
    'Ajay Krishnan,9605003344,KL 39 K 9921,Tata,Nexon,2026-06-30,6,',
    `"Mathew, K. J.",9447004455,KL 63 B 4410,Toyota,Innova Crysta,18-03-2026,4,"1,12,000"`,
    'Devika S,98950,KL 08 BD 1188,Honda,City,2026-05-02,6,30000',
    'Unni Raj,9061005566,,Kia,Seltos,2026-02-10,6,22000',
    `Ramesh P,9846006677,${existing ? formatReg(existing.registration_number) : 'KL 07 BX 4521'},Maruti Suzuki,Swift,2026-03-01,6,61000`,
    `${existingCustomer?.name ?? 'Anil Kumar'},${existingCustomer?.phone ?? '9847012345'},KL 07 DE 5150,Renault,Kwid,2026-01-20,6,15000`,
    'Ann Teresa,9188007788,KL 05 AH 3030,Volkswagen,Polo,31/02/2026,6,',
    'Binoy Thomas,9895001122,KL 07 CQ 2201,Maruti Suzuki,Baleno,2026-04-12,6,38500',
  ]
  return rows.join('\r\n')
}
