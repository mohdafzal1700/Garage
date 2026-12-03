/**
 * Business rules from the project report (section 5), implemented once here.
 * They double as the reference for the Django services + pytest cases:
 *  1. A vehicle becomes due and appears on Today.
 *  2. Only a saved result counts as contact.
 *  3. Call later / No answer need a next date. Not due yet moves the due date.
 *  4. Booked stores the visit date; a missed booking returns to the list.
 *  5. Opening a job card links it to the open follow-up.
 *  6. Completing a periodic service closes the cycle and starts the next one
 *     (one transaction). Repair-only jobs don't reset the schedule.
 *  7. Went elsewhere closes the cycle with a reason.
 */
import type {
  Channel,
  CompleteJobPayload,
  DailyPoint,
  FollowUpPayload,
  FollowUpResult,
  JobCardPayload,
  JobCardUpdatePayload,
  JobStatus,
  MonthlyReport,
  NewCustomerPayload,
  NewVehiclePayload,
  ReportRecord,
  ReportTotals,
  ServiceType,
  TodayBucket,
  TodayItem,
  TodayResponse,
} from '@/lib/api/types'
import { addDaysISO, addMonthsISO, dateOf, isValidISODate, monthRange, shiftMonth } from '@/lib/dates'
import { isValidPhone, normalizePhone } from '@/lib/format'
import { isValidReg, normalizeReg } from '@/lib/vehicle'
import { activeCycle, cycleContext, cycleFollowups, nextId, scheduleOfVehicle } from './db'
import {
  ACTIVE_CYCLE_STATUSES,
  type Db,
  type DbBusiness,
  type DbCustomer,
  type DbCycle,
  type DbFollowUp,
  type DbJobCard,
  type DbUser,
  type DbVehicle,
} from './schema'
import { customerRef, followUpOut, scheduleOut, vehicleRef } from './serialize'

/* ----------------------------------------------------------------- errors */

export class HttpError extends Error {
  readonly status: number
  readonly data: unknown

  constructor(status: number, data: unknown) {
    super(`HTTP ${status}`)
    this.status = status
    this.data = data
  }
}

type Errors = Record<string, unknown>

export const badRequest = (errors: Errors) => new HttpError(400, errors)
export const notFound = () => new HttpError(404, { detail: 'Not found.' })
export const forbidden = () => new HttpError(403, { detail: 'You do not have permission to perform this action.' })

export const RESULTS: FollowUpResult[] = ['booked', 'call_later', 'no_answer', 'not_due_yet', 'went_elsewhere']
const CHANNELS: Channel[] = ['call', 'whatsapp', 'in_person']
const SERVICE_TYPES: ServiceType[] = ['periodic', 'repair']

function parseAmount(value: unknown): number | null | 'invalid' {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return 'invalid'
  return Math.round(n * 100) / 100
}

function parseKm(value: unknown): number | null | 'invalid' {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
  if (!Number.isInteger(n) || n < 0 || n > 2_000_000) return 'invalid'
  return n
}

/* ---------------------------------------------------------------- Today */

export function bucketFor(
  cycle: DbCycle,
  last: DbFollowUp | undefined,
  today: string,
  windowDays: number,
): TodayBucket | null {
  if (cycle.status === 'booked') {
    if (!cycle.booked_date) return null
    if (cycle.booked_date === today) return 'arriving'
    return cycle.booked_date < today ? 'overdue' : null // rule 4: missed booking returns
  }
  if (cycle.status !== 'open') return null
  const awaitingCallback = last?.result === 'call_later' || last?.result === 'no_answer'
  if (awaitingCallback) return cycle.next_action_date && cycle.next_action_date <= today ? 'callback' : null
  if (cycle.due_date < today) return 'overdue'
  if (cycle.due_date <= addDaysISO(today, windowDays)) return 'upcoming'
  return null
}

export function buildToday(db: Db, business: DbBusiness, today: string): TodayResponse {
  const windowDays = business.settings.today_window_days
  const buckets: Record<TodayBucket, TodayItem[]> = { overdue: [], callback: [], arriving: [], upcoming: [] }

  for (const cycle of db.cycles) {
    if (cycle.business_id !== business.id) continue
    if (cycle.status !== 'open' && cycle.status !== 'booked') continue
    const { schedule, vehicle, customer } = cycleContext(db, cycle)
    if (customer.do_not_contact) continue
    const followups = cycleFollowups(db, cycle.id)
    const last = followups[followups.length - 1]
    const bucket = bucketFor(cycle, last, today, windowDays)
    if (!bucket) continue
    buckets[bucket].push({
      cycle_id: cycle.id,
      bucket,
      due_date: cycle.due_date,
      next_action_date: cycle.next_action_date,
      booked_date: cycle.booked_date,
      status: cycle.status,
      missed_booking: cycle.status === 'booked' && !!cycle.booked_date && cycle.booked_date < today,
      attempts: followups.length,
      last_followup: last ? followUpOut(db, last) : null,
      customer: customerRef(customer),
      vehicle: vehicleRef(vehicle),
      schedule: scheduleOut(schedule),
    })
  }

  const byDue = (a: TodayItem, b: TodayItem) => a.due_date.localeCompare(b.due_date)
  buckets.overdue.sort((a, b) => (a.missed_booking === b.missed_booking ? byDue(a, b) : a.missed_booking ? -1 : 1))
  buckets.callback.sort(
    (a, b) => (a.next_action_date ?? '').localeCompare(b.next_action_date ?? '') || b.attempts - a.attempts,
  )
  buckets.arriving.sort((a, b) => a.customer.name.localeCompare(b.customer.name))
  buckets.upcoming.sort(byDue)

  const todays = db.followups
    .filter((f) => f.business_id === business.id && dateOf(f.contacted_at) === today)
    .sort((a, b) => b.contacted_at.localeCompare(a.contacted_at))

  const recent = todays.slice(0, 8).flatMap((f) => {
    const cycle = db.cycles.find((c) => c.id === f.cycle_id)
    if (!cycle) return []
    const { vehicle, customer } = cycleContext(db, cycle)
    return [{ ...followUpOut(db, f), customer: customerRef(customer), vehicle: vehicleRef(vehicle) }]
  })

  return {
    date: today,
    window_days: windowDays,
    overdue: buckets.overdue,
    callbacks: buckets.callback,
    arriving: buckets.arriving,
    upcoming: buckets.upcoming,
    done_today: todays.length,
    recent,
  }
}

/* ------------------------------------------------------------ follow-ups */

export function recordFollowUp(
  db: Db,
  cycle: DbCycle,
  input: Partial<FollowUpPayload>,
  user: DbUser,
  today: string,
  now: string,
): DbFollowUp {
  const errors: Record<string, string[]> = {}
  const result = input.result
  if (!result || !RESULTS.includes(result)) errors.result = ['Choose what happened.']
  const channel = input.channel ?? 'call'
  if (!CHANNELS.includes(channel)) errors.channel = ['Choose how the customer was contacted.']
  const note = (input.note ?? '').trim()
  if (note.length > 500) errors.note = ['Keep the note under 500 characters.']

  const dateField = (field: 'next_date' | 'booked_date', label: string, strictlyAfterToday = false) => {
    const value = input[field]
    if (!value) {
      errors[field] = [`${label} is required.`]
      return null
    }
    if (!isValidISODate(value)) {
      errors[field] = ['Enter a valid date.']
      return null
    }
    if (strictlyAfterToday ? value <= today : value < today) {
      errors[field] = [strictlyAfterToday ? `${label} must be after today.` : `${label} can't be in the past.`]
      return null
    }
    return value
  }

  let nextDate: string | null = null
  let bookedDate: string | null = null
  let reason = ''
  if (result === 'booked') bookedDate = dateField('booked_date', 'Visit date')
  if (result === 'call_later' || result === 'no_answer') nextDate = dateField('next_date', 'Next follow-up date')
  if (result === 'not_due_yet') nextDate = dateField('next_date', 'New due date', true)
  if (result === 'went_elsewhere') {
    reason = (input.closed_reason ?? '').trim()
    if (!reason) errors.closed_reason = ['Choose a reason.']
  }
  if (Object.keys(errors).length || !result) throw badRequest(errors)

  if (cycle.status === 'closed') throw badRequest({ non_field_errors: ['This follow-up is already closed.'] })
  if (cycle.status === 'in_service') {
    throw badRequest({ non_field_errors: ['This vehicle is already in the workshop with an open job card.'] })
  }
  const { customer, schedule } = cycleContext(db, cycle)
  if (customer.do_not_contact) throw badRequest({ non_field_errors: ['This customer asked not to be contacted.'] })

  const followUp: DbFollowUp = {
    id: nextId(db),
    business_id: cycle.business_id,
    cycle_id: cycle.id,
    user_id: user.id,
    channel,
    result,
    note,
    contacted_at: now,
    next_date: nextDate,
    booked_date: bookedDate,
    closed_reason: reason,
  }
  db.followups.push(followUp)

  switch (result) {
    case 'booked':
      cycle.status = 'booked'
      cycle.booked_date = bookedDate
      cycle.next_action_date = bookedDate
      break
    case 'call_later':
    case 'no_answer':
      cycle.status = 'open'
      cycle.booked_date = null
      cycle.next_action_date = nextDate
      break
    case 'not_due_yet':
      cycle.status = 'open'
      cycle.booked_date = null
      cycle.due_date = nextDate ?? cycle.due_date
      cycle.next_action_date = nextDate
      schedule.next_due_date = nextDate
      break
    case 'went_elsewhere':
      cycle.status = 'closed'
      cycle.booked_date = null
      cycle.next_action_date = null
      cycle.closed_reason = `Went elsewhere: ${reason}`
      cycle.closed_at = now
      break
  }
  return followUp
}

/* ------------------------------------------------- customers & vehicles */

interface CleanVehicle {
  registration_number: string
  make: string
  model: string
  last_service_date: string | null
  interval_months: number
  next_due_date: string
  last_km: number | null
}

export function validateVehicle(
  db: Db,
  business: DbBusiness,
  input: Partial<NewVehiclePayload>,
  today: string,
  takenInRequest: Set<string> = new Set(),
): { errors: Record<string, string[]>; clean: CleanVehicle | null } {
  const errors: Record<string, string[]> = {}
  const reg = normalizeReg(String(input.registration_number ?? ''))
  if (!reg) errors.registration_number = ['Vehicle number is required.']
  else if (!isValidReg(reg)) errors.registration_number = ['Enter a valid number, like KL 07 BX 4521.']
  else if (takenInRequest.has(reg)) errors.registration_number = ['This vehicle is listed twice.']
  else if (db.vehicles.some((v) => v.business_id === business.id && v.registration_number === reg)) {
    errors.registration_number = ['This vehicle is already registered.']
  }
  const make = String(input.make ?? '').trim()
  if (!make) errors.make = ['Make is required.']
  const model = String(input.model ?? '').trim()

  const last = input.last_service_date || null
  if (last && !isValidISODate(last)) errors.last_service_date = ['Enter a valid date.']
  else if (last && last > today) errors.last_service_date = ["Last service can't be in the future."]

  const interval = Number(input.interval_months ?? business.settings.default_interval_months)
  if (!Number.isInteger(interval) || interval < 1 || interval > 24) errors.interval_months = ['Use 1 to 24 months.']

  let due = input.next_due_date || null
  if (due && !isValidISODate(due)) errors.next_due_date = ['Enter a valid date.']
  if (!due && !errors.interval_months && !errors.last_service_date) {
    due = last ? addMonthsISO(last, interval) : today
  }

  const km = parseKm(input.last_km)
  if (km === 'invalid') errors.last_km = ['Enter kilometres as a whole number.']

  if (Object.keys(errors).length || !due || km === 'invalid') return { errors, clean: null }
  return {
    errors,
    clean: {
      registration_number: reg,
      make,
      model,
      last_service_date: last,
      interval_months: interval,
      next_due_date: due,
      last_km: km,
    },
  }
}

export function createVehicle(db: Db, customer: DbCustomer, clean: CleanVehicle, now: string): DbVehicle {
  const vehicle: DbVehicle = {
    id: nextId(db),
    business_id: customer.business_id,
    customer_id: customer.id,
    registration_number: clean.registration_number,
    make: clean.make,
    model: clean.model,
    created_at: now,
  }
  db.vehicles.push(vehicle)
  const scheduleId = nextId(db)
  db.schedules.push({
    id: scheduleId,
    business_id: customer.business_id,
    vehicle_id: vehicle.id,
    interval_months: clean.interval_months,
    last_service_date: clean.last_service_date,
    next_due_date: clean.next_due_date,
    last_km: clean.last_km,
  })
  db.cycles.push({
    id: nextId(db),
    business_id: customer.business_id,
    schedule_id: scheduleId,
    due_date: clean.next_due_date,
    next_action_date: clean.next_due_date,
    status: 'open',
    booked_date: null,
    closed_reason: '',
    closed_at: null,
    created_at: now,
  })
  return vehicle
}

export function validateCustomerFields(
  db: Db,
  business: DbBusiness,
  input: { name?: unknown; phone?: unknown },
  excludeId?: number,
) {
  const errors: Record<string, string[]> = {}
  const name = String(input.name ?? '').trim()
  if (!name) errors.name = ['Name is required.']
  else if (name.length > 80) errors.name = ['Keep the name under 80 characters.']
  const phone = normalizePhone(String(input.phone ?? ''))
  if (!phone) errors.phone = ['Phone number is required.']
  else if (!isValidPhone(phone)) errors.phone = ['Enter a 10-digit mobile number.']
  else if (db.customers.some((c) => c.business_id === business.id && c.phone === phone && c.id !== excludeId)) {
    errors.phone = ['A customer with this phone number already exists.']
  }
  return { errors, name, phone }
}

export function createCustomer(
  db: Db,
  business: DbBusiness,
  input: Partial<NewCustomerPayload>,
  today: string,
  now: string,
): DbCustomer {
  const { errors, name, phone } = validateCustomerFields(db, business, input)
  const taken = new Set<string>()
  const vehicleErrors: Record<string, string[]>[] = []
  const cleanVehicles: CleanVehicle[] = []
  for (const v of input.vehicles ?? []) {
    const { errors: ve, clean } = validateVehicle(db, business, v, today, taken)
    vehicleErrors.push(ve)
    if (clean) {
      taken.add(clean.registration_number)
      cleanVehicles.push(clean)
    }
  }
  if (vehicleErrors.some((e) => Object.keys(e).length)) (errors as Errors).vehicles = vehicleErrors
  if (Object.keys(errors).length) throw badRequest(errors)

  const customer: DbCustomer = {
    id: nextId(db),
    business_id: business.id,
    name,
    phone,
    do_not_contact: false,
    contact_permission_note: String(input.contact_permission_note ?? '').trim(),
    created_at: now,
  }
  db.customers.push(customer)
  for (const v of cleanVehicles) createVehicle(db, customer, v, now)
  return customer
}

/* -------------------------------------------------------------- job cards */

function nextJobNumber(db: Db, businessId: number) {
  const max = db.job_cards
    .filter((j) => j.business_id === businessId)
    .reduce((m, j) => Math.max(m, Number(j.number.replace(/\D/g, '')) || 0), 1000)
  return `JC-${max + 1}`
}

export function createJobCard(
  db: Db,
  business: DbBusiness,
  user: DbUser,
  input: Partial<JobCardPayload>,
  today: string,
  now: string,
): DbJobCard {
  const errors: Record<string, string[]> = {}
  const vehicle = db.vehicles.find((v) => v.id === input.vehicle && v.business_id === business.id)
  if (!vehicle) errors.vehicle = ['Choose a vehicle.']
  const type = input.service_type ?? 'periodic'
  if (!SERVICE_TYPES.includes(type)) errors.service_type = ['Choose a service type.']
  const status = input.status ?? 'open'
  if (status !== 'open' && status !== 'in_progress') errors.status = ['New job cards start as Open or In progress.']
  const date = input.date ?? today
  if (!isValidISODate(date)) errors.date = ['Enter a valid date.']
  else if (date > today) errors.date = ["Job date can't be in the future."]
  const complaint = String(input.complaint ?? '').trim()
  if (!complaint) errors.complaint = ['Write what the customer needs.']
  const km = parseKm(input.km)
  if (km === 'invalid') errors.km = ['Enter kilometres as a whole number.']
  const amount = parseAmount(input.amount)
  if (amount === 'invalid') errors.amount = ['Enter a valid amount.']
  if (Object.keys(errors).length || !vehicle || km === 'invalid' || amount === 'invalid') throw badRequest(errors)

  const schedule = scheduleOfVehicle(db, vehicle.id)
  const cycle = schedule ? activeCycle(db, schedule.id) : undefined
  const canLink = !!cycle && cycle.status !== 'in_service'
  const job: DbJobCard = {
    id: nextId(db),
    business_id: business.id,
    number: nextJobNumber(db, business.id),
    vehicle_id: vehicle.id,
    cycle_id: null,
    service_type: type,
    status,
    date,
    completed_at: null,
    km,
    complaint,
    work_done: String(input.work_done ?? '').trim(),
    parts_notes: String(input.parts_notes ?? '').trim(),
    amount: amount === null ? null : amount.toFixed(2),
    created_by: user.id,
    created_at: now,
  }
  if (input.link_cycle !== false && canLink && cycle) {
    job.cycle_id = cycle.id // rule 5: the visit is linked to the open follow-up
    cycle.status = 'in_service'
    cycle.next_action_date = null
  }
  db.job_cards.push(job)
  return job
}

export function updateJobCard(db: Db, job: DbJobCard, input: Partial<JobCardUpdatePayload>, today: string) {
  const errors: Record<string, string[]> = {}
  const closed = job.status === 'completed' || job.status === 'cancelled'
  const nextStatus = input.status as JobStatus | undefined
  if (nextStatus !== undefined) {
    if ((nextStatus as string) === 'completed') errors.status = ['Use "Complete job" to finish a job card.']
    else if (!['open', 'in_progress', 'cancelled'].includes(nextStatus)) errors.status = ['Unknown status.']
    else if (closed && nextStatus !== job.status) errors.status = ['Completed or cancelled job cards cannot change status.']
  }
  if (input.service_type !== undefined && !SERVICE_TYPES.includes(input.service_type)) {
    errors.service_type = ['Choose a service type.']
  }
  if (input.complaint !== undefined && !input.complaint.trim()) errors.complaint = ['Write what the customer needs.']
  const km = input.km === undefined ? undefined : parseKm(input.km)
  if (km === 'invalid') errors.km = ['Enter kilometres as a whole number.']
  const amount = input.amount === undefined ? undefined : parseAmount(input.amount)
  if (amount === 'invalid') errors.amount = ['Enter a valid amount.']
  if (Object.keys(errors).length || km === 'invalid' || amount === 'invalid') throw badRequest(errors)

  if (input.service_type !== undefined && !closed) job.service_type = input.service_type
  if (input.complaint !== undefined) job.complaint = input.complaint.trim()
  if (input.work_done !== undefined) job.work_done = input.work_done.trim()
  if (input.parts_notes !== undefined) job.parts_notes = input.parts_notes.trim()
  if (km !== undefined) job.km = km
  if (amount !== undefined) job.amount = amount === null ? null : amount.toFixed(2)

  if (nextStatus && nextStatus !== job.status && !closed) {
    job.status = nextStatus
    if (nextStatus === 'cancelled' && job.cycle_id) {
      const cycle = db.cycles.find((c) => c.id === job.cycle_id)
      if (cycle?.status === 'in_service') {
        // The visit fell through: put the customer back on the follow-up list.
        cycle.status = 'open'
        cycle.booked_date = null
        cycle.next_action_date = today
      }
    }
  }
  return job
}

export function completeJobCard(
  db: Db,
  job: DbJobCard,
  input: Partial<CompleteJobPayload>,
  today: string,
  now: string,
): { job: DbJobCard; nextDue: string | null } {
  // Double-tap protection: the second request finds the job already completed.
  if (job.status === 'completed') throw new HttpError(409, { detail: 'This job card is already completed.' })
  if (job.status === 'cancelled') throw badRequest({ non_field_errors: ['A cancelled job card cannot be completed.'] })

  const errors: Record<string, string[]> = {}
  const amount = parseAmount(input.amount)
  if (amount === null) errors.amount = ['Enter the billed amount.']
  if (amount === 'invalid') errors.amount = ['Enter a valid amount.']
  const nextDueInput = input.next_due_date || null
  if (nextDueInput && !isValidISODate(nextDueInput)) errors.next_due_date = ['Enter a valid date.']
  else if (nextDueInput && nextDueInput <= today) errors.next_due_date = ['Next service must be after today.']
  if (Object.keys(errors).length || amount === null || amount === 'invalid') throw badRequest(errors)

  const schedule = scheduleOfVehicle(db, job.vehicle_id)
  if (!schedule) throw new HttpError(500, { detail: 'Vehicle has no schedule.' })

  job.status = 'completed'
  job.completed_at = now
  job.amount = amount.toFixed(2)
  if (input.work_done !== undefined && input.work_done.trim()) job.work_done = input.work_done.trim()

  let nextDue: string | null = null
  if (job.service_type === 'periodic') {
    // Close this cycle (and any other active one) and open the next, atomically.
    for (const c of db.cycles) {
      if (c.schedule_id === schedule.id && ACTIVE_CYCLE_STATUSES.includes(c.status)) {
        c.status = 'closed'
        c.closed_reason = `Serviced (${job.number})`
        c.closed_at = now
        c.next_action_date = null
      }
    }
    schedule.last_service_date = job.date
    if (job.km !== null) schedule.last_km = job.km
    nextDue = nextDueInput ?? addMonthsISO(job.date, schedule.interval_months)
    schedule.next_due_date = nextDue
    db.cycles.push({
      id: nextId(db),
      business_id: job.business_id,
      schedule_id: schedule.id,
      due_date: nextDue,
      next_action_date: nextDue,
      status: 'open',
      booked_date: null,
      closed_reason: '',
      closed_at: null,
      created_at: now,
    })
  } else if (job.cycle_id) {
    // Repair-only: the periodic service is still due, so the cycle goes back to the list.
    const cycle = db.cycles.find((c) => c.id === job.cycle_id)
    if (cycle?.status === 'in_service') {
      cycle.status = 'open'
      cycle.next_action_date = cycle.due_date
    }
  }
  return { job, nextDue }
}

/* ----------------------------------------------------------------- report */

function inRange(date: string, start: string, end: string) {
  return date >= start && date <= end
}

function cyclesContactedIn(db: Db, businessId: number, month: string) {
  const { start, end } = monthRange(month)
  const monthFollowups = db.followups.filter(
    (f) => f.business_id === businessId && inRange(dateOf(f.contacted_at), start, end),
  )
  const byCycle = new Map<number, DbFollowUp[]>()
  for (const f of monthFollowups) byCycle.set(f.cycle_id, [...(byCycle.get(f.cycle_id) ?? []), f])
  return { monthFollowups, byCycle }
}

function summarise(db: Db, byCycle: Map<number, DbFollowUp[]>): { totals: ReportTotals; records: ReportRecord[] } {
  let booked = 0
  let cameIn = 0
  let billed = 0
  const records: ReportRecord[] = []
  for (const [cycleId, inMonth] of byCycle) {
    const cycle = db.cycles.find((c) => c.id === cycleId)
    if (!cycle) continue
    const { vehicle, customer } = cycleContext(db, cycle)
    const all = cycleFollowups(db, cycleId)
    const bookings = all.filter((f) => f.result === 'booked')
    const jobs = db.job_cards
      .filter((j) => j.cycle_id === cycleId && j.status !== 'cancelled')
      .sort((a, b) => a.date.localeCompare(b.date))
    const amount = jobs
      .filter((j) => j.status === 'completed')
      .reduce((sum, j) => sum + Number(j.amount ?? 0), 0)
    if (bookings.length) booked++
    if (jobs.length) cameIn++
    billed += amount
    const staff = [...new Set(inMonth.map((f) => db.users.find((u) => u.id === f.user_id)?.full_name ?? 'Unknown'))]
    records.push({
      cycle_id: cycleId,
      customer: customerRef(customer),
      vehicle: vehicleRef(vehicle),
      first_contact: inMonth[0]?.contacted_at ?? '',
      attempts: inMonth.length,
      last_result: (all[all.length - 1] ?? inMonth[inMonth.length - 1])?.result ?? 'no_answer',
      booked_date: bookings[bookings.length - 1]?.booked_date ?? null,
      came_in_date: jobs[0]?.date ?? null,
      billed_amount: amount ? amount.toFixed(2) : null,
      staff,
    })
  }
  records.sort((a, b) => b.first_contact.localeCompare(a.first_contact))
  return {
    totals: { followed_up: byCycle.size, booked, came_in: cameIn, billed_amount: billed.toFixed(2) },
    records,
  }
}

export function buildMonthlyReport(db: Db, business: DbBusiness, month: string, today: string): MonthlyReport {
  const current = cyclesContactedIn(db, business.id, month)
  const previous = cyclesContactedIn(db, business.id, shiftMonth(month, -1))
  const { totals, records } = summarise(db, current.byCycle)
  const { totals: prevTotals } = summarise(db, previous.byCycle)
  const { start, end } = monthRange(month)

  const dueCycles = db.cycles.filter((c) => c.business_id === business.id && inRange(c.due_date, start, end))
  const dueContacted = dueCycles.filter((c) => db.followups.some((f) => f.cycle_id === c.id)).length

  const daily: DailyPoint[] = []
  const last = end < today ? end : today
  for (let d = start; d <= last; d = addDaysISO(d, 1)) {
    const point: DailyPoint = { date: d, total: 0, booked: 0, call_later: 0, no_answer: 0, not_due_yet: 0, went_elsewhere: 0 }
    for (const f of current.monthFollowups) {
      if (dateOf(f.contacted_at) !== d) continue
      point.total++
      point[f.result]++
    }
    daily.push(point)
  }

  const results = RESULTS.map((result) => ({
    result,
    count: current.monthFollowups.filter((f) => f.result === result).length,
  })).sort((a, b) => b.count - a.count)

  const staffMap = new Map<number, { user_id: number; name: string; followups: number; booked: number }>()
  for (const f of current.monthFollowups) {
    const user = db.users.find((u) => u.id === f.user_id)
    const row = staffMap.get(f.user_id) ?? { user_id: f.user_id, name: user?.full_name ?? 'Unknown', followups: 0, booked: 0 }
    row.followups++
    if (f.result === 'booked') row.booked++
    staffMap.set(f.user_id, row)
  }

  return {
    month,
    totals,
    previous: prevTotals,
    due_in_month: dueCycles.length,
    due_contacted: dueContacted,
    followups_logged: current.monthFollowups.length,
    daily,
    results,
    staff: [...staffMap.values()].sort((a, b) => b.followups - a.followups),
    records,
  }
}
