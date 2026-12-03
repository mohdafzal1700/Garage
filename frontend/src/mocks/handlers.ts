/**
 * Route table of the demo backend. Each handler mirrors a DRF view:
 * permission check → queryset scoped to request.user's business → serializer.
 */
import type {
  BusinessSettings,
  CompleteJobPayload,
  CustomerFilter,
  FollowUpPayload,
  JobCardPayload,
  JobCardUpdatePayload,
  JobStatus,
  NewCustomerPayload,
  NewMemberPayload,
  NewVehiclePayload,
  Paginated,
  SchedulePayload,
  UpdateCustomerPayload,
  VehicleSearchResult,
  WaBulkSendPayload,
  WaConfig,
  WaSegment,
  WaSendPayload,
  WaTemplatePayload,
  VoiceCampaignPayload,
  VoiceChatPayload,
  VoiceConfig,
  VoiceScriptPayload,
} from '@/lib/api/types'
import { addDaysISO, isValidISODate, monthKey, todayISO } from '@/lib/dates'
import { isValidPhone, normalizePhone } from '@/lib/format'
import { normalizeReg } from '@/lib/vehicle'
import { activeCycle, cycleFollowups, getDb, nextId, resetDb, saveDb, scheduleOfVehicle } from './db'
import { commitImport, previewImport, sampleCsv, templateCsv } from './imports'
import {
  HttpError,
  badRequest,
  buildMonthlyReport,
  buildToday,
  completeJobCard,
  createCustomer,
  createJobCard,
  createVehicle,
  forbidden,
  notFound,
  recordFollowUp,
  updateJobCard,
  validateCustomerFields,
  validateVehicle,
} from './rules'
import type { Db, DbBusiness, DbCustomer, DbUser } from './schema'
import {
  customerDetailOut,
  customerListOut,
  customerRef,
  cycleOut,
  followUpOut,
  jobCardOut,
  meOf,
  vehicleOut,
  vehicleRef,
} from './serialize'
import {
  campaignPreview,
  campaignStart,
  converse,
  createScript,
  listCalls,
  listScripts,
  overview as voiceOverview,
  patchVoiceConfig,
  settleVoice,
  todayVoiceChips,
  updateScript,
} from './voice'
import {
  bulkPreview,
  bulkSend,
  createTemplate,
  listEvents,
  listMessages,
  listTemplates,
  listThreads,
  markThreadRead,
  overview as waOverview,
  patchConfig,
  patchEvent,
  sendMessage,
  settleReplies,
  templateOut,
  threadDetail,
  todayChips,
  updateTemplate,
  windowOf,
} from './whatsapp'

/* ------------------------------------------------------------------ router */

interface BaseCtx {
  db: Db
  params: Record<string, string>
  query: URLSearchParams
  body: unknown
  form: FormData | null
  today: string
  now: string
  url: URL
}
interface Ctx extends BaseCtx {
  user: DbUser
  business: DbBusiness
}
type Handler = (ctx: Ctx) => Response | Promise<Response>
type PublicHandler = (ctx: BaseCtx & { user: DbUser | null }) => Response | Promise<Response>

interface Route {
  method: string
  regex: RegExp
  keys: string[]
  handler: Handler | PublicHandler
  isPublic: boolean
}

const routes: Route[] = []

function compile(path: string) {
  const keys: string[] = []
  const pattern = path.replace(/\/:(\w+)/g, (_m, key: string) => {
    keys.push(key)
    return key === 'id' ? '/(\\d+)' : '/([^/]+)'
  })
  return { regex: new RegExp(`^${pattern}$`), keys }
}

const on = (method: string, path: string, handler: Handler) =>
  routes.push({ method, ...compile(path), handler, isPublic: false })
const onPublic = (method: string, path: string, handler: PublicHandler) =>
  routes.push({ method, ...compile(path), handler, isPublic: true })

function json(data: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function download(content: string, type: string, fileName: string) {
  return new Response('﻿' + content, {
    status: 200,
    headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${fileName}"` },
  })
}

function paginate<T>(items: T[], ctx: BaseCtx, defaultSize = 20): Paginated<T> {
  const size = Math.min(100, Math.max(1, Number(ctx.query.get('page_size')) || defaultSize))
  const page = Math.max(1, Number(ctx.query.get('page')) || 1)
  const link = (p: number) => {
    const u = new URL(ctx.url.href)
    u.searchParams.set('page', String(p))
    return u.pathname + u.search
  }
  return {
    count: items.length,
    next: page * size < items.length ? link(page + 1) : null,
    previous: page > 1 ? link(page - 1) : null,
    results: items.slice((page - 1) * size, page * size),
  }
}

const requireOwner = (ctx: Ctx) => {
  if (ctx.user.role !== 'owner') throw forbidden()
}

const body = <T>(ctx: BaseCtx) => (ctx.body ?? {}) as Partial<T>

/** get_object_or_404(Model, pk=id, business=request.business) */
function owned<T extends { id: number; business_id: number }>(rows: T[], id: string | undefined, ctx: Ctx): T {
  const row = rows.find((r) => r.id === Number(id) && r.business_id === ctx.business.id)
  if (!row) throw notFound()
  return row
}

function settingsOut(b: DbBusiness): BusinessSettings {
  return { name: b.name, type: b.type, phone: b.phone, address: b.address, ...b.settings }
}

function matchesCustomer(db: Db, c: DbCustomer, raw: string) {
  const s = raw.trim().toLowerCase()
  if (!s) return true
  if (c.name.toLowerCase().includes(s)) return true
  const digits = s.replace(/\D/g, '')
  if (digits.length >= 3 && c.phone.includes(digits)) return true
  const reg = normalizeReg(s)
  return reg.length >= 2 && db.vehicles.some((v) => v.customer_id === c.id && v.registration_number.includes(reg))
}

/* -------------------------------------------------------------------- auth */

onPublic('GET', '/api/auth/csrf/', () => {
  if (!document.cookie.includes('csrftoken=')) {
    document.cookie = `csrftoken=demo${Math.random().toString(36).slice(2)}; path=/; SameSite=Lax`
  }
  return json({ detail: 'CSRF cookie set' })
})

onPublic('POST', '/api/auth/login/', (ctx) => {
  const { username = '', password = '' } = body<{ username: string; password: string }>(ctx)
  const user = ctx.db.users.find((u) => u.username.toLowerCase() === username.trim().toLowerCase())
  if (!user || user.password !== password) {
    throw badRequest({ non_field_errors: ['Wrong username or password.'] })
  }
  if (!user.is_active) throw badRequest({ non_field_errors: ['This account is turned off. Ask the garage owner.'] })
  ctx.db.session_user_id = user.id
  user.last_login = ctx.now
  return json(meOf(ctx.db, user))
})

onPublic('POST', '/api/auth/logout/', (ctx) => {
  ctx.db.session_user_id = null
  return json(null, 204)
})

on('GET', '/api/auth/me/', (ctx) => json(meOf(ctx.db, ctx.user)))

/* ------------------------------------------------------------------- today */

on('GET', '/api/today/', (ctx) => {
  const nowMs = new Date(ctx.now).getTime()
  settleReplies(ctx.db, ctx.business, nowMs)
  const today = buildToday(ctx.db, ctx.business, ctx.today)
  settleVoice(ctx.db, ctx.business, nowMs)
  const chips = todayChips(ctx.db, ctx.business, nowMs)
  const voiceChips = todayVoiceChips(ctx.db, ctx.business, nowMs)
  for (const list of [today.overdue, today.callbacks, today.arriving, today.upcoming]) {
    for (const item of list) {
      item.whatsapp = chips.get(item.customer.id) ?? null
      item.voice = voiceChips.get(item.customer.id) ?? null
    }
  }
  return json(today)
})

/* --------------------------------------------------------------- customers */

on('GET', '/api/customers/', (ctx) => {
  const search = ctx.query.get('search') ?? ''
  const filter = (ctx.query.get('filter') ?? 'all') as CustomerFilter
  const soon = addDaysISO(ctx.today, 30)
  const items = ctx.db.customers
    .filter((c) => c.business_id === ctx.business.id && matchesCustomer(ctx.db, c, search))
    .map((c) => customerListOut(ctx.db, c))
    .filter((c) => {
      if (filter === 'dnc') return c.do_not_contact
      if (filter === 'overdue') return !c.do_not_contact && !!c.next_due_date && c.next_due_date < ctx.today
      if (filter === 'due_soon') {
        return !c.do_not_contact && !!c.next_due_date && c.next_due_date >= ctx.today && c.next_due_date <= soon
      }
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  return json(paginate(items, ctx))
})

on('POST', '/api/customers/', (ctx) => {
  const customer = createCustomer(ctx.db, ctx.business, body<NewCustomerPayload>(ctx), ctx.today, ctx.now)
  return json(customerDetailOut(ctx.db, customer), 201)
})

on('GET', '/api/customers/check-duplicate/', (ctx) => {
  const phone = normalizePhone(ctx.query.get('phone') ?? '')
  const reg = normalizeReg(ctx.query.get('registration_number') ?? '')
  const mine = ctx.db.customers.filter((c) => c.business_id === ctx.business.id)
  const customer = phone.length === 10 ? mine.find((c) => c.phone === phone) : undefined
  const vehicle =
    reg.length >= 6
      ? ctx.db.vehicles.find((v) => v.business_id === ctx.business.id && v.registration_number === reg)
      : undefined
  const vehicleOwner = vehicle ? mine.find((c) => c.id === vehicle.customer_id) : undefined
  return json({
    customer: customer
      ? {
          ...customerRef(customer),
          vehicles: ctx.db.vehicles.filter((v) => v.customer_id === customer.id).map(vehicleRef),
        }
      : null,
    vehicle: vehicle && vehicleOwner ? { ...vehicleRef(vehicle), customer: customerRef(vehicleOwner) } : null,
  })
})

on('GET', '/api/customers/export/', (ctx) => {
  requireOwner(ctx)
  const lines = [['name', 'phone', 'do_not_contact', 'contact_permission_note', 'vehicles']]
  for (const c of ctx.db.customers.filter((x) => x.business_id === ctx.business.id)) {
    const regs = ctx.db.vehicles.filter((v) => v.customer_id === c.id).map((v) => v.registration_number)
    lines.push([c.name, c.phone, c.do_not_contact ? 'yes' : 'no', c.contact_permission_note, regs.join(' ')])
  }
  const csv = lines.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\r\n')
  return download(csv, 'text/csv', 'customers.csv')
})

on('GET', '/api/customers/:id/', (ctx) => json(customerDetailOut(ctx.db, owned(ctx.db.customers, ctx.params.id, ctx))))

on('PATCH', '/api/customers/:id/', (ctx) => {
  const customer = owned(ctx.db.customers, ctx.params.id, ctx)
  const input = body<UpdateCustomerPayload>(ctx)
  if (input.name !== undefined || input.phone !== undefined) {
    const { errors, name, phone } = validateCustomerFields(
      ctx.db,
      ctx.business,
      { name: input.name ?? customer.name, phone: input.phone ?? customer.phone },
      customer.id,
    )
    if (Object.keys(errors).length) throw badRequest(errors)
    customer.name = name
    customer.phone = phone
  }
  if (input.do_not_contact !== undefined) customer.do_not_contact = !!input.do_not_contact
  if (input.contact_permission_note !== undefined) customer.contact_permission_note = input.contact_permission_note.trim()
  return json(customerDetailOut(ctx.db, customer))
})

on('DELETE', '/api/customers/:id/', (ctx) => {
  requireOwner(ctx)
  const customer = owned(ctx.db.customers, ctx.params.id, ctx)
  const vehicleIds = new Set(ctx.db.vehicles.filter((v) => v.customer_id === customer.id).map((v) => v.id))
  const scheduleIds = new Set(ctx.db.schedules.filter((s) => vehicleIds.has(s.vehicle_id)).map((s) => s.id))
  const cycleIds = new Set(ctx.db.cycles.filter((c) => scheduleIds.has(c.schedule_id)).map((c) => c.id))
  ctx.db.followups = ctx.db.followups.filter((f) => !cycleIds.has(f.cycle_id))
  ctx.db.job_cards = ctx.db.job_cards.filter((j) => !vehicleIds.has(j.vehicle_id))
  ctx.db.cycles = ctx.db.cycles.filter((c) => !cycleIds.has(c.id))
  ctx.db.schedules = ctx.db.schedules.filter((s) => !scheduleIds.has(s.id))
  ctx.db.vehicles = ctx.db.vehicles.filter((v) => !vehicleIds.has(v.id))
  ctx.db.customers = ctx.db.customers.filter((c) => c.id !== customer.id)
  return json(null, 204)
})

on('GET', '/api/customers/:id/history/', (ctx) => {
  const customer = owned(ctx.db.customers, ctx.params.id, ctx)
  const vehicles = ctx.db.vehicles.filter((v) => v.customer_id === customer.id)
  const followups = vehicles.flatMap((v) => {
    const s = scheduleOfVehicle(ctx.db, v.id)
    if (!s) return []
    return ctx.db.cycles
      .filter((c) => c.schedule_id === s.id)
      .flatMap((c) => cycleFollowups(ctx.db, c.id))
      .map((f) => ({ ...followUpOut(ctx.db, f), vehicle: vehicleRef(v) }))
  })
  const vehicleIds = new Set(vehicles.map((v) => v.id))
  const jobCards = ctx.db.job_cards.filter((j) => vehicleIds.has(j.vehicle_id)).map((j) => jobCardOut(ctx.db, j))
  return json({ followups, job_cards: jobCards })
})

on('GET', '/api/customers/:id/export/', (ctx) => {
  const customer = owned(ctx.db.customers, ctx.params.id, ctx)
  const detail = customerDetailOut(ctx.db, customer)
  const vehicleIds = new Set(detail.vehicles.map((v) => v.id))
  const payload = {
    exported_at: ctx.now,
    customer: { ...detail, vehicles: undefined },
    vehicles: detail.vehicles,
    job_cards: ctx.db.job_cards.filter((j) => vehicleIds.has(j.vehicle_id)).map((j) => jobCardOut(ctx.db, j)),
  }
  return download(JSON.stringify(payload, null, 2), 'application/json', `customer-${customer.id}.json`)
})

/* ---------------------------------------------------------------- vehicles */

on('GET', '/api/vehicles/', (ctx) => {
  const search = (ctx.query.get('search') ?? '').trim()
  const mine = ctx.db.vehicles.filter((v) => v.business_id === ctx.business.id)
  const results: VehicleSearchResult[] = mine
    .flatMap((v) => {
      const customer = ctx.db.customers.find((c) => c.id === v.customer_id)
      if (!customer) return []
      const reg = normalizeReg(search)
      const hit =
        !search ||
        matchesCustomer(ctx.db, customer, search) ||
        (reg.length >= 2 && v.registration_number.includes(reg))
      if (!hit) return []
      const s = scheduleOfVehicle(ctx.db, v.id)
      const cycle = s ? activeCycle(ctx.db, s.id) : undefined
      return [
        {
          ...vehicleRef(v),
          customer: customerRef(customer),
          interval_months: s?.interval_months ?? 6,
          open_cycle: cycle
            ? { id: cycle.id, status: cycle.status, due_date: cycle.due_date, booked_date: cycle.booked_date }
            : null,
        },
      ]
    })
    .sort((a, b) => {
      // Vehicles booked for today float to the top: they are the ones arriving.
      const score = (r: VehicleSearchResult) =>
        r.open_cycle?.status === 'booked' && r.open_cycle.booked_date === ctx.today ? 0 : r.open_cycle?.status === 'booked' ? 1 : 2
      return score(a) - score(b) || a.customer.name.localeCompare(b.customer.name)
    })
    .slice(0, 8)
  return json(results)
})

on('POST', '/api/vehicles/', (ctx) => {
  const input = body<NewVehiclePayload & { customer: number }>(ctx)
  const customer = owned(ctx.db.customers, String(input.customer), ctx)
  const { errors, clean } = validateVehicle(ctx.db, ctx.business, input, ctx.today)
  if (!clean) throw badRequest(errors)
  const vehicle = createVehicle(ctx.db, customer, clean, ctx.now)
  return json(vehicleOut(ctx.db, vehicle), 201)
})

on('PATCH', '/api/schedules/:id/', (ctx) => {
  const schedule = owned(ctx.db.schedules, ctx.params.id, ctx)
  const input = body<SchedulePayload>(ctx)
  const errors: Record<string, string[]> = {}
  if (input.interval_months !== undefined) {
    const n = Number(input.interval_months)
    if (!Number.isInteger(n) || n < 1 || n > 24) errors.interval_months = ['Use 1 to 24 months.']
  }
  if (input.next_due_date !== undefined) {
    if (!isValidISODate(input.next_due_date)) errors.next_due_date = ['Enter a valid date.']
    else if (input.next_due_date < ctx.today) errors.next_due_date = ["Due date can't be in the past."]
  }
  if (Object.keys(errors).length) throw badRequest(errors)

  if (input.interval_months !== undefined) schedule.interval_months = Number(input.interval_months)
  if (input.next_due_date) {
    schedule.next_due_date = input.next_due_date
    const cycle = activeCycle(ctx.db, schedule.id)
    if (cycle?.status === 'open') {
      const last = cycleFollowups(ctx.db, cycle.id).at(-1)
      cycle.due_date = input.next_due_date
      if (last?.result !== 'call_later' && last?.result !== 'no_answer') cycle.next_action_date = input.next_due_date
    } else if (!cycle) {
      // No active follow-up (e.g. went elsewhere): start a fresh cycle.
      ctx.db.cycles.push({
        id: nextId(ctx.db),
        business_id: schedule.business_id,
        schedule_id: schedule.id,
        due_date: input.next_due_date,
        next_action_date: input.next_due_date,
        status: 'open',
        booked_date: null,
        closed_reason: '',
        closed_at: null,
        created_at: ctx.now,
      })
    }
  }
  const vehicle = ctx.db.vehicles.find((v) => v.id === schedule.vehicle_id)
  if (!vehicle) throw notFound()
  return json(vehicleOut(ctx.db, vehicle))
})

/* ------------------------------------------------------------------ cycles */

on('GET', '/api/cycles/:id/', (ctx) => {
  const cycle = owned(ctx.db.cycles, ctx.params.id, ctx)
  return json({ ...cycleOut(ctx.db, cycle), followups: cycleFollowups(ctx.db, cycle.id).map((f) => followUpOut(ctx.db, f)) })
})

on('POST', '/api/cycles/:id/followups/', (ctx) => {
  const cycle = owned(ctx.db.cycles, ctx.params.id, ctx)
  recordFollowUp(ctx.db, cycle, body<FollowUpPayload>(ctx), ctx.user, ctx.today, ctx.now)
  return json(cycleOut(ctx.db, cycle), 201)
})

/* --------------------------------------------------------------- job cards */

on('GET', '/api/job-cards/', (ctx) => {
  const status = ctx.query.get('status') as JobStatus | null
  const search = (ctx.query.get('search') ?? '').trim().toLowerCase()
  const rows = ctx.db.job_cards
    .filter((j) => j.business_id === ctx.business.id && (!status || j.status === status))
    .map((j) => jobCardOut(ctx.db, j))
    .filter((j) => {
      if (!search) return true
      const reg = normalizeReg(search)
      const digits = search.replace(/\D/g, '')
      return (
        j.number.toLowerCase().includes(search) ||
        j.customer.name.toLowerCase().includes(search) ||
        (digits.length >= 3 && j.customer.phone.includes(digits)) ||
        (reg.length >= 2 && j.vehicle.registration_number.includes(reg))
      )
    })
    .sort((a, b) =>
      status === 'open' || status === 'in_progress'
        ? a.date.localeCompare(b.date) || a.number.localeCompare(b.number)
        : (b.completed_at ?? b.created_at).localeCompare(a.completed_at ?? a.created_at),
    )
  return json(paginate(rows, ctx))
})

on('GET', '/api/job-cards/counts/', (ctx) => {
  const counts = { open: 0, in_progress: 0, completed: 0, cancelled: 0 }
  for (const j of ctx.db.job_cards) if (j.business_id === ctx.business.id) counts[j.status]++
  return json(counts)
})

on('POST', '/api/job-cards/', (ctx) => {
  const job = createJobCard(ctx.db, ctx.business, ctx.user, body<JobCardPayload>(ctx), ctx.today, ctx.now)
  return json(jobCardOut(ctx.db, job), 201)
})

on('GET', '/api/job-cards/:id/', (ctx) => json(jobCardOut(ctx.db, owned(ctx.db.job_cards, ctx.params.id, ctx))))

on('PATCH', '/api/job-cards/:id/', (ctx) => {
  const job = owned(ctx.db.job_cards, ctx.params.id, ctx)
  updateJobCard(ctx.db, job, body<JobCardUpdatePayload>(ctx), ctx.today)
  return json(jobCardOut(ctx.db, job))
})

on('POST', '/api/job-cards/:id/complete/', (ctx) => {
  const job = owned(ctx.db.job_cards, ctx.params.id, ctx)
  const { nextDue } = completeJobCard(ctx.db, job, body<CompleteJobPayload>(ctx), ctx.today, ctx.now)
  return json({ job_card: jobCardOut(ctx.db, job), next_due_date: nextDue })
})

/* ----------------------------------------------------------------- reports */

on('GET', '/api/reports/monthly/', (ctx) => {
  requireOwner(ctx)
  const month = ctx.query.get('month') ?? monthKey(ctx.today)
  if (!/^\d{4}-\d{2}$/.test(month)) throw badRequest({ month: ['Use YYYY-MM.'] })
  return json(buildMonthlyReport(ctx.db, ctx.business, month, ctx.today))
})

/* ---------------------------------------------------------- settings/staff */

on('GET', '/api/settings/', (ctx) => json(settingsOut(ctx.business)))

on('PATCH', '/api/settings/', (ctx) => {
  requireOwner(ctx)
  const input = body<BusinessSettings>(ctx)
  const errors: Record<string, string[]> = {}
  if (input.name !== undefined && !input.name.trim()) errors.name = ['Garage name is required.']
  if (input.phone !== undefined && !isValidPhone(input.phone)) errors.phone = ['Enter a 10-digit mobile number.']
  if (input.type !== undefined && !['car', 'two_wheeler'].includes(input.type)) errors.type = ['Choose a garage type.']
  if (input.default_interval_months !== undefined) {
    const n = Number(input.default_interval_months)
    if (!Number.isInteger(n) || n < 1 || n > 24) errors.default_interval_months = ['Use 1 to 24 months.']
  }
  if (input.today_window_days !== undefined) {
    const n = Number(input.today_window_days)
    if (!Number.isInteger(n) || n < 1 || n > 30) errors.today_window_days = ['Use 1 to 30 days.']
  }
  for (const key of ['message_template_en', 'message_template_ml'] as const) {
    const t = input[key]
    if (t !== undefined && !t.trim()) errors[key] = ['Message text is required.']
    if (t !== undefined && t.length > 1000) errors[key] = ['Keep the message under 1,000 characters.']
  }
  if (Object.keys(errors).length) throw badRequest(errors)

  const b = ctx.business
  if (input.name !== undefined) b.name = input.name.trim()
  if (input.phone !== undefined) b.phone = normalizePhone(input.phone)
  if (input.address !== undefined) b.address = input.address.trim()
  if (input.type !== undefined) b.type = input.type
  if (input.default_interval_months !== undefined) b.settings.default_interval_months = Number(input.default_interval_months)
  if (input.today_window_days !== undefined) b.settings.today_window_days = Number(input.today_window_days)
  if (input.message_language !== undefined) b.settings.message_language = input.message_language === 'ml' ? 'ml' : 'en'
  if (input.message_template_en !== undefined) b.settings.message_template_en = input.message_template_en
  if (input.message_template_ml !== undefined) b.settings.message_template_ml = input.message_template_ml
  return json(settingsOut(b))
})

function memberOut(db: Db, u: DbUser, month: string) {
  return {
    id: u.id,
    username: u.username,
    full_name: u.full_name,
    phone: u.phone,
    role: u.role,
    is_active: u.is_active,
    last_login: u.last_login,
    followups_this_month: db.followups.filter((f) => f.user_id === u.id && f.contacted_at.slice(0, 7) === month).length,
  }
}

on('GET', '/api/staff/', (ctx) => {
  requireOwner(ctx)
  const month = monthKey(ctx.today)
  return json(
    ctx.db.users
      .filter((u) => u.business_id === ctx.business.id)
      .sort((a, b) => (a.role === b.role ? a.full_name.localeCompare(b.full_name) : a.role === 'owner' ? -1 : 1))
      .map((u) => memberOut(ctx.db, u, month)),
  )
})

on('POST', '/api/staff/', (ctx) => {
  requireOwner(ctx)
  const input = body<NewMemberPayload>(ctx)
  const errors: Record<string, string[]> = {}
  const username = (input.username ?? '').trim().toLowerCase()
  if (!input.full_name?.trim()) errors.full_name = ['Name is required.']
  if (!/^[a-z0-9_.]{3,30}$/.test(username)) errors.username = ['3–30 letters, numbers, dots or underscores.']
  else if (ctx.db.users.some((u) => u.username === username)) errors.username = ['This username is taken.']
  if (input.phone && !isValidPhone(input.phone)) errors.phone = ['Enter a 10-digit mobile number.']
  if (input.role !== 'owner' && input.role !== 'staff') errors.role = ['Choose a role.']
  if (!input.password || input.password.length < 6) errors.password = ['Use at least 6 characters.']
  if (Object.keys(errors).length) throw badRequest(errors)
  const user: DbUser = {
    id: nextId(ctx.db),
    business_id: ctx.business.id,
    username,
    password: input.password ?? '',
    full_name: (input.full_name ?? '').trim(),
    phone: normalizePhone(input.phone ?? ''),
    role: input.role ?? 'staff',
    is_active: true,
    last_login: null,
  }
  ctx.db.users.push(user)
  return json(memberOut(ctx.db, user, monthKey(ctx.today)), 201)
})

on('PATCH', '/api/staff/:id/', (ctx) => {
  requireOwner(ctx)
  const member = owned(ctx.db.users, ctx.params.id, ctx)
  const input = body<{ role: 'owner' | 'staff'; is_active: boolean }>(ctx)
  if (member.id === ctx.user.id) throw badRequest({ non_field_errors: ["You can't change your own access."] })
  if (input.role !== undefined) member.role = input.role === 'owner' ? 'owner' : 'staff'
  if (input.is_active !== undefined) member.is_active = !!input.is_active
  return json(memberOut(ctx.db, member, monthKey(ctx.today)))
})

/* ------------------------------------------------------------------ import */

on('GET', '/api/imports/template/', (ctx) => {
  requireOwner(ctx)
  return download(templateCsv(), 'text/csv', 'customer-import-template.csv')
})

on('POST', '/api/imports/preview/', async (ctx) => {
  requireOwner(ctx)
  const file = ctx.form?.get('file')
  if (!(file instanceof File)) throw badRequest({ file: ['Choose a file to upload.'] })
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    throw badRequest({
      file: ['The demo reads .csv files. Excel files are parsed by the Django server (openpyxl) once it is connected. In Excel use “Save as → CSV”.'],
    })
  }
  if (file.size > 2_000_000) throw badRequest({ file: ['Keep the file under 2 MB.'] })
  const preview = previewImport(ctx.db, ctx.business, file.name, await file.text(), ctx.today)
  const count = (s: string) => preview.rows.filter((r) => r.status === s).length
  return json({
    id: preview.id,
    file_name: preview.file_name,
    total: preview.rows.length,
    ok: count('ok'),
    errors: count('error'),
    duplicates: count('duplicate'),
    rows: preview.rows,
  })
})

on('POST', '/api/imports/:key/commit/', (ctx) => {
  requireOwner(ctx)
  const imp = ctx.db.imports.find((x) => x.id === ctx.params.key && x.business_id === ctx.business.id)
  if (!imp) throw notFound()
  return json(commitImport(ctx.db, ctx.business, imp, ctx.today, ctx.now))
})

/* ---------------------------------------------------------------- whatsapp */

const nowMsOf = (ctx: BaseCtx) => new Date(ctx.now).getTime()

on('GET', '/api/whatsapp/overview/', (ctx) => {
  settleReplies(ctx.db, ctx.business, nowMsOf(ctx))
  return json(waOverview(ctx.db, ctx.business, ctx.query.get('month') ?? '', nowMsOf(ctx)))
})

on('GET', '/api/whatsapp/messages/', (ctx) => {
  settleReplies(ctx.db, ctx.business, nowMsOf(ctx))
  const items = listMessages(
    ctx.db,
    ctx.business,
    {
      status: ctx.query.get('status') ?? 'all',
      search: ctx.query.get('search') ?? '',
      customer: Number(ctx.query.get('customer')) || 0,
    },
    nowMsOf(ctx),
  )
  return json(paginate(items, ctx, 25))
})

on('POST', '/api/whatsapp/messages/', (ctx) =>
  json(sendMessage(ctx.db, ctx.business, ctx.user, body<WaSendPayload>(ctx), ctx.now), 201),
)

on('GET', '/api/whatsapp/window/:id/', (ctx) => {
  owned(ctx.db.customers, ctx.params.id, ctx)
  const w = windowOf(ctx.db, ctx.business, Number(ctx.params.id), nowMsOf(ctx))
  return json({ window_open: w.open, window_closes_at: w.closes_at })
})

on('GET', '/api/whatsapp/bulk/preview/', (ctx) => {
  const { all: _all, ...preview } = bulkPreview(
    ctx.db,
    ctx.business,
    {
      segment: (ctx.query.get('segment') ?? 'overdue') as WaSegment,
      template_key: ctx.query.get('template_key') ?? '',
      language: ctx.query.get('language') === 'ml' ? 'ml' : 'en',
    },
    ctx.today,
    nowMsOf(ctx),
  )
  return json(preview)
})

on('POST', '/api/whatsapp/bulk/send/', (ctx) =>
  json(bulkSend(ctx.db, ctx.business, ctx.user, body<WaBulkSendPayload>(ctx), ctx.today, ctx.now)),
)

on('GET', '/api/whatsapp/threads/', (ctx) => {
  settleReplies(ctx.db, ctx.business, nowMsOf(ctx))
  return json(listThreads(ctx.db, ctx.business, nowMsOf(ctx)))
})

on('GET', '/api/whatsapp/threads/:id/', (ctx) => json(threadDetail(ctx.db, ctx.business, Number(ctx.params.id), nowMsOf(ctx))))

on('POST', '/api/whatsapp/threads/:id/read/', (ctx) => {
  markThreadRead(ctx.db, ctx.business, Number(ctx.params.id), nowMsOf(ctx))
  return json(null, 204)
})

on('GET', '/api/whatsapp/templates/', (ctx) => json(listTemplates(ctx.db, ctx.business, nowMsOf(ctx))))

on('POST', '/api/whatsapp/templates/', (ctx) => {
  requireOwner(ctx)
  const row = createTemplate(ctx.db, ctx.business, body<WaTemplatePayload>(ctx), ctx.now)
  return json(templateOut(ctx.db, ctx.business, row, nowMsOf(ctx)), 201)
})

on('PATCH', '/api/whatsapp/templates/:id/', (ctx) => {
  requireOwner(ctx)
  const row = updateTemplate(ctx.db, ctx.business, Number(ctx.params.id), body<WaTemplatePayload>(ctx), ctx.now)
  return json(templateOut(ctx.db, ctx.business, row, nowMsOf(ctx)))
})

on('GET', '/api/whatsapp/events/', (ctx) => json(listEvents(ctx.db, ctx.business, ctx.today, nowMsOf(ctx))))

on('PATCH', '/api/whatsapp/events/:key/', (ctx) => {
  requireOwner(ctx)
  patchEvent(ctx.db, ctx.business, ctx.params.key ?? '', body<{ enabled: boolean; days: number; template_key: string | null }>(ctx))
  return json(listEvents(ctx.db, ctx.business, ctx.today, nowMsOf(ctx)))
})

on('PATCH', '/api/whatsapp/config/', (ctx) => {
  requireOwner(ctx)
  return json(patchConfig(ctx.business, body<WaConfig>(ctx)))
})

/* ------------------------------------------------------------- voice calls */

on('GET', '/api/voice/overview/', (ctx) => {
  settleVoice(ctx.db, ctx.business, nowMsOf(ctx))
  return json(voiceOverview(ctx.db, ctx.business, nowMsOf(ctx)))
})

on('GET', '/api/voice/calls/', (ctx) => {
  settleVoice(ctx.db, ctx.business, nowMsOf(ctx))
  return json(
    paginate(
      listCalls(ctx.db, ctx.business, { status: ctx.query.get('status') ?? 'all', search: ctx.query.get('search') ?? '' }, nowMsOf(ctx)),
      ctx,
      25,
    ),
  )
})

on('GET', '/api/voice/campaign/preview/', (ctx) =>
  json(
    campaignPreview(
      ctx.db,
      ctx.business,
      {
        segment: (ctx.query.get('segment') ?? 'overdue') as WaSegment,
        script_key: ctx.query.get('script_key') ?? '',
        language: ctx.query.get('language') === 'ml' ? 'ml' : 'en',
      },
      ctx.today,
      nowMsOf(ctx),
    ),
  ),
)

on('POST', '/api/voice/campaign/start/', (ctx) =>
  json(campaignStart(ctx.db, ctx.business, ctx.user, body<VoiceCampaignPayload>(ctx), ctx.today, ctx.now)),
)

on('GET', '/api/voice/scripts/', (ctx) => json(listScripts(ctx.db, ctx.business, nowMsOf(ctx))))

on('POST', '/api/voice/scripts/', (ctx) => {
  requireOwner(ctx)
  const row = createScript(ctx.db, ctx.business, body<VoiceScriptPayload>(ctx), ctx.now)
  return json(listScripts(ctx.db, ctx.business, nowMsOf(ctx)).find((s) => s.id === row.id), 201)
})

on('PATCH', '/api/voice/scripts/:id/', (ctx) => {
  requireOwner(ctx)
  const row = updateScript(ctx.db, ctx.business, Number(ctx.params.id), body<VoiceScriptPayload>(ctx))
  return json(listScripts(ctx.db, ctx.business, nowMsOf(ctx)).find((s) => s.id === row.id))
})

on('PATCH', '/api/voice/config/', (ctx) => {
  requireOwner(ctx)
  return json(patchVoiceConfig(ctx.business, body<VoiceConfig>(ctx), ctx.now))
})

on('POST', '/api/voice/conversation/', (ctx) => json(converse(ctx.db, ctx.business, body<VoiceChatPayload>(ctx), ctx.today)))

/* -------------------------------------------------------------- demo only */

onPublic('POST', '/api/demo/reset/', () => {
  resetDb()
  return json(null, 204)
})

on('GET', '/api/demo/sample-import/', (ctx) => {
  requireOwner(ctx)
  return download(sampleCsv(ctx.db, ctx.business), 'text/csv', 'sample-customers.csv')
})

/* ---------------------------------------------------------------- dispatch */

export async function handleRequest(method: string, url: URL, init?: RequestInit): Promise<Response> {
  const db = getDb()
  const route = routes.find((r) => r.method === method && r.regex.test(url.pathname))
  if (!route) {
    const known = routes.some((r) => r.regex.test(url.pathname))
    return json({ detail: known ? `Method "${method}" not allowed.` : 'Not found.' }, known ? 405 : 404)
  }

  const match = url.pathname.match(route.regex)
  const params = Object.fromEntries(route.keys.map((k, i) => [k, match?.[i + 1] ?? '']))
  let parsed: unknown
  let form: FormData | null = null
  if (init?.body instanceof FormData) form = init.body
  else if (typeof init?.body === 'string' && init.body) {
    try {
      parsed = JSON.parse(init.body)
    } catch {
      return json({ detail: 'JSON parse error.' }, 400)
    }
  }

  const user = db.session_user_id
    ? (db.users.find((u) => u.id === db.session_user_id && u.is_active) ?? null)
    : null
  const base: BaseCtx = { db, params, query: url.searchParams, body: parsed, form, today: todayISO(), now: new Date().toISOString(), url }

  // Emulate transaction.atomic(): a failed write leaves no partial changes.
  const snapshot = method === 'GET' ? null : JSON.stringify(db)
  try {
    let response: Response
    if (route.isPublic) {
      response = await (route.handler as PublicHandler)({ ...base, user })
    } else {
      if (!user) return json({ detail: 'Authentication credentials were not provided.' }, 403)
      const business = db.businesses.find((b) => b.id === user.business_id)
      if (!business) return json({ detail: 'No business for this user.' }, 403)
      response = await (route.handler as Handler)({ ...base, user, business })
    }
    if (method !== 'GET') saveDb()
    return response
  } catch (err) {
    if (snapshot) Object.assign(db, JSON.parse(snapshot) as Db)
    if (err instanceof HttpError) return json(err.data, err.status)
    console.error('[demo api]', err)
    return json({ detail: 'Server error.' }, 500)
  }
}
