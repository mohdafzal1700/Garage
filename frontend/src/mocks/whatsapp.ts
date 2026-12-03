/**
 * WhatsApp module of the demo backend: messages, templates, automatic-message rules, the reply
 * inbox and the connection settings. Everything is scoped to one business, as Django must.
 *
 * Messages in `tap` mode only record that staff opened WhatsApp. Messages in `api` mode get a
 * delivery timeline when they are created (see `simulate`) that unfolds as real time passes, so
 * the screens can show sent, delivered, read, failed and replies without a real WhatsApp account.
 */
import type {
  MessageLanguage,
  TodayWhatsApp,
  WaBulkPreview,
  WaBulkRecipient,
  WaBulkSendPayload,
  WaBulkSendResult,
  WaCategory,
  WaConfig,
  WaCounters,
  WaEventKey,
  WaEventRule,
  WaKind,
  WaMessage,
  WaOverview,
  WaReplyTag,
  WaSegment,
  WaSendPayload,
  WaSendResponse,
  WaStatus,
  WaTemplate,
  WaTemplatePayload,
  WaThread,
  WaThreadDetail,
  WaThreadEvent,
} from '@/lib/api/types'
import { addDaysISO, dateOf, diffDays, monthRange } from '@/lib/dates'
import { formatPhone, isValidPhone, normalizePhone } from '@/lib/format'
import { renderTemplate } from '@/lib/whatsapp'
import { cycleContext } from './db'
import { badRequest, notFound } from './rules'
import type { Db, DbBusiness, DbCustomer, DbUser, DbWaMessage, DbWaTemplate } from './schema'
import { customerRef, vehicleRef } from './serialize'
import { WA_EVENT_META, WA_EVENT_ORDER } from './wa-defaults'

const DAY_MS = 86_400_000
const KINDS: WaKind[] = ['due_reminder', 'thank_you', 'poster', 'link', 'message', 'followup']
const SEGMENTS: WaSegment[] = ['overdue', 'due_7', 'due_30', 'no_visit_12m']

/* -------------------------------------------------------------- simulation */

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const FAIL_REASONS = [
  'Number is not on WhatsApp',
  'Undeliverable: the phone has been off for a long time',
  'Recipient could not be reached right now',
]

const REPLIES: { text: string; tag: WaReplyTag }[] = [
  { text: 'Yes, please book. Saturday morning is fine.', tag: 'book' },
  { text: 'Ok, tomorrow 10 AM.', tag: 'book' },
  { text: 'Please call me.', tag: 'call_me' },
  { text: 'How much will it cost?', tag: 'question' },
  { text: 'Can I come after the 15th?', tag: 'question' },
]
const POSTER_REPLIES: { text: string; tag: WaReplyTag }[] = [
  { text: 'Interested. Please call me.', tag: 'call_me' },
  { text: 'What is the price?', tag: 'question' },
  { text: 'BOOK', tag: 'book' },
]
const STOP_REPLY = { text: 'STOP', tag: 'stop' as WaReplyTag }

type Simulation = Pick<
  DbWaMessage,
  'fails' | 'failure_reason' | 'delivered_after_s' | 'read_after_s' | 'reply_after_s' | 'reply_text' | 'reply_tag'
>

export function simulate(phone: string, id: number, kind: WaKind): Simulation {
  const h = hash(`${phone}:${id}`)
  const r = (n: number, shift: number) => (h >>> shift) % n
  const fails = r(100, 0) < 12
  const delivered = 3 + r(5, 3)
  const read = r(100, 7) < 65 ? delivered + 6 + r(25, 9) : null
  const replies = kind === 'poster' ? POSTER_REPLIES : REPLIES
  const wantsReply = !fails && read !== null && kind !== 'thank_you' && r(100, 13) < 40
  const reply = r(100, 21) < 6 ? STOP_REPLY : (replies[r(replies.length, 25)] ?? REPLIES[0]!)
  return {
    fails,
    failure_reason: fails ? (FAIL_REASONS[r(FAIL_REASONS.length, 11)] ?? FAIL_REASONS[0]!) : '',
    delivered_after_s: delivered,
    read_after_s: fails ? null : read,
    reply_after_s: wantsReply && read !== null ? read + 10 + r(40, 17) : null,
    reply_text: wantsReply ? reply.text : '',
    reply_tag: wantsReply ? reply.tag : null,
  }
}

const startMs = (m: DbWaMessage) => new Date(m.scheduled_for ?? m.created_at).getTime()

export function statusNow(m: DbWaMessage, nowMs: number): WaStatus {
  if (m.mode === 'tap') return 'opened'
  const start = startMs(m)
  if (nowMs < start) return 'scheduled'
  const elapsed = (nowMs - start) / 1000
  if (m.fails) return elapsed < 3 ? 'sent' : 'failed'
  if (elapsed < m.delivered_after_s) return 'sent'
  if (m.read_after_s !== null && elapsed >= m.read_after_s) return 'read'
  return 'delivered'
}

function replyVisible(m: DbWaMessage, nowMs: number) {
  return m.mode === 'api' && !m.fails && m.reply_after_s !== null && (nowMs - startMs(m)) / 1000 >= m.reply_after_s
}

const replyAtMs = (m: DbWaMessage) => startMs(m) + (m.reply_after_s ?? 0) * 1000

/* ------------------------------------------------------------- serializers */

export function messageOut(db: Db, m: DbWaMessage, nowMs: number): WaMessage {
  const customer = m.customer_id ? db.customers.find((c) => c.id === m.customer_id) : undefined
  const vehicle = m.vehicle_id ? db.vehicles.find((v) => v.id === m.vehicle_id) : undefined
  const user = db.users.find((u) => u.id === m.user_id)
  const status = statusNow(m, nowMs)
  return {
    id: m.id,
    customer: customer ? customerRef(customer) : null,
    phone: m.phone,
    vehicle: vehicle ? vehicleRef(vehicle) : null,
    kind: m.kind,
    template_key: m.template_key,
    template_name: m.template_name,
    language: m.language,
    category: m.category,
    mode: m.mode,
    status,
    failure_reason: status === 'failed' ? m.failure_reason : '',
    text: m.text,
    cost: status === 'failed' || status === 'scheduled' ? 0 : m.cost,
    sent_at: m.scheduled_for ?? m.created_at,
    scheduled_for: m.scheduled_for,
    user_name: user?.full_name ?? 'System',
    reply: replyVisible(m, nowMs)
      ? { text: m.reply_text, tag: m.reply_tag, at: new Date(replyAtMs(m)).toISOString(), unread: !m.reply_read }
      : null,
  }
}

const mine = (db: Db, business: DbBusiness) => db.wa_messages.filter((m) => m.business_id === business.id)

/** A customer who replied STOP is added to "do not contact", as the plan requires. */
export function settleReplies(db: Db, business: DbBusiness, nowMs: number) {
  for (const m of mine(db, business)) {
    if (m.reply_tag !== 'stop' || !replyVisible(m, nowMs) || !m.customer_id) continue
    const customer = db.customers.find((c) => c.id === m.customer_id)
    if (customer && !customer.do_not_contact) {
      customer.do_not_contact = true
      customer.contact_permission_note = `Replied STOP on WhatsApp (${dateOf(new Date(replyAtMs(m)).toISOString())})`
    }
  }
}

/* -------------------------------------------------------------- templates */

const PROMO = /\b(offer|discount|sale|\d+\s?% ?off|free|limited time|special price|hurry)\b/i
const MISLEADING = /(100\s?% ?free|guarantee[d]?|assured|lottery|win a)/i
const APPROVAL_MS = 8000

export function templateText(business: DbBusiness, t: DbWaTemplate, lang: MessageLanguage): string {
  if (t.key === 'due_reminder') {
    return lang === 'ml' ? business.settings.message_template_ml : business.settings.message_template_en
  }
  return lang === 'ml' ? t.text_ml : t.text_en
}

export function templateStatusNow(t: DbWaTemplate, nowMs: number): { status: DbWaTemplate['status']; reason: string } {
  if (t.status !== 'pending') return { status: t.status, reason: t.rejection_reason }
  if (nowMs - new Date(t.submitted_at).getTime() < APPROVAL_MS) return { status: 'pending', reason: '' }
  if (MISLEADING.test(`${t.text_en} ${t.text_ml}`)) {
    return { status: 'rejected', reason: "Contains a claim that can mislead (for example '100% free'). Reword it and submit again." }
  }
  return { status: 'approved', reason: '' }
}

const rateOf = (config: WaConfig, category: WaCategory) =>
  category === 'marketing' ? config.rate_marketing : config.rate_utility

export function templateOut(db: Db, business: DbBusiness, t: DbWaTemplate, nowMs: number): WaTemplate {
  const state = templateStatusNow(t, nowMs)
  const since = nowMs - 30 * DAY_MS
  const uses = mine(db, business).filter((m) => m.template_key === t.key && new Date(m.created_at).getTime() >= since).length
  return {
    id: t.id,
    key: t.key,
    name: t.name,
    kind: t.kind,
    category: t.category,
    requested_category: t.requested_category,
    reclassified: t.reclassified,
    status: state.status,
    rejection_reason: state.reason,
    text_en: templateText(business, t, 'en'),
    text_ml: templateText(business, t, 'ml'),
    has_image: t.has_image,
    image_title: t.image_title,
    system: t.system,
    cost_per_message: rateOf(business.whatsapp, t.category),
    uses_30d: uses,
  }
}

export function listTemplates(db: Db, business: DbBusiness, nowMs: number): WaTemplate[] {
  return db.wa_templates
    .filter((t) => t.business_id === business.id)
    .map((t) => templateOut(db, business, t, nowMs))
    .sort((a, b) => Number(b.system) - Number(a.system) || a.name.localeCompare(b.name))
}

function validateTemplate(input: Partial<WaTemplatePayload>, partial: boolean): WaTemplatePayload {
  const errors: Record<string, string[]> = {}
  const name = (input.name ?? '').trim()
  const textEn = (input.text_en ?? '').trim()
  const textMl = (input.text_ml ?? '').trim()
  if (!partial || input.name !== undefined) {
    if (!name) errors.name = ['Give the template a name.']
    else if (name.length > 60) errors.name = ['Keep the name under 60 characters.']
  }
  if (!partial || input.text_en !== undefined) {
    if (!textEn) errors.text_en = ['Write the message in English.']
    else if (textEn.length > 1000) errors.text_en = ['Keep the message under 1000 characters.']
  }
  if (textMl.length > 1000) errors.text_ml = ['Keep the message under 1000 characters.']
  if (input.kind !== undefined && !KINDS.includes(input.kind)) errors.kind = ['Choose what the message is for.']
  if (input.category !== undefined && input.category !== 'utility' && input.category !== 'marketing') {
    errors.category = ['Choose utility or marketing.']
  }
  if (Object.keys(errors).length) throw badRequest(errors)
  return {
    name,
    kind: input.kind ?? 'message',
    category: input.category ?? 'utility',
    text_en: textEn,
    text_ml: textMl,
    has_image: !!input.has_image,
    image_title: (input.image_title ?? '').trim().slice(0, 60),
  }
}

/** Meta, not the garage, decides the final category: promotional wording makes it marketing. */
function classify(requested: WaCategory, text: string): { category: WaCategory; reclassified: boolean } {
  if (requested === 'utility' && PROMO.test(text)) return { category: 'marketing', reclassified: true }
  return { category: requested, reclassified: false }
}

export function createTemplate(db: Db, business: DbBusiness, input: Partial<WaTemplatePayload>, nowIso: string): DbWaTemplate {
  const data = validateTemplate(input, false)
  const verdict = classify(data.category, `${data.text_en} ${data.text_ml}`)
  const base = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'template'
  let key = base
  for (let n = 2; db.wa_templates.some((t) => t.business_id === business.id && t.key === key); n++) key = `${base}_${n}`
  db.seq += 1
  const row: DbWaTemplate = {
    id: db.seq,
    business_id: business.id,
    key,
    name: data.name,
    kind: data.kind,
    category: verdict.category,
    requested_category: data.category,
    reclassified: verdict.reclassified,
    status: 'pending',
    rejection_reason: '',
    text_en: data.text_en,
    text_ml: data.text_ml,
    has_image: data.has_image,
    image_title: data.image_title,
    system: false,
    created_at: nowIso,
    submitted_at: nowIso,
  }
  db.wa_templates.push(row)
  return row
}

export function updateTemplate(
  db: Db,
  business: DbBusiness,
  id: number,
  input: Partial<WaTemplatePayload>,
  nowIso: string,
): DbWaTemplate {
  const t = db.wa_templates.find((x) => x.id === id && x.business_id === business.id)
  if (!t) throw notFound()
  const data = validateTemplate(
    {
      name: input.name ?? t.name,
      kind: input.kind ?? t.kind,
      category: input.category ?? t.requested_category,
      text_en: input.text_en ?? t.text_en,
      text_ml: input.text_ml ?? t.text_ml,
      has_image: input.has_image ?? t.has_image,
      image_title: input.image_title ?? t.image_title,
    },
    false,
  )
  if (t.system) {
    // The due reminder is the same text as Settings, Message text.
    business.settings.message_template_en = data.text_en
    business.settings.message_template_ml = data.text_ml
    return t
  }
  const verdict = classify(data.category, `${data.text_en} ${data.text_ml}`)
  Object.assign(t, {
    name: data.name,
    kind: data.kind,
    category: verdict.category,
    requested_category: data.category,
    reclassified: verdict.reclassified,
    text_en: data.text_en,
    text_ml: data.text_ml,
    has_image: data.has_image,
    image_title: data.image_title,
    status: 'pending' as const,
    rejection_reason: '',
    submitted_at: nowIso,
  })
  return t
}

function approvedTemplate(db: Db, business: DbBusiness, key: string | null, nowMs: number): DbWaTemplate {
  const t = key ? db.wa_templates.find((x) => x.business_id === business.id && x.key === key) : undefined
  if (!t) throw badRequest({ template_key: ['Choose an approved template.'] })
  const state = templateStatusNow(t, nowMs)
  if (state.status !== 'approved') {
    throw badRequest({ template_key: [`“${t.name}” is ${state.status}. Only approved templates can be sent.`] })
  }
  return t
}

/* ----------------------------------------------------------------- config */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const CHECKLIST_KEYS = ['business_verified', 'number_ready', 'templates_approved', 'payment_method', 'webhook'] as const

export function patchConfig(business: DbBusiness, input: Partial<WaConfig>): WaConfig {
  const c = business.whatsapp
  const errors: Record<string, string[]> = {}
  const next: WaConfig = { ...c, checklist: { ...c.checklist } }

  if (input.checklist && typeof input.checklist === 'object') {
    for (const k of CHECKLIST_KEYS) if (typeof input.checklist[k] === 'boolean') next.checklist[k] = input.checklist[k]
  }
  if (input.vendor !== undefined) {
    if (input.vendor !== 'direct' && input.vendor !== 'vendor') errors.vendor = ['Choose direct or vendor.']
    else next.vendor = input.vendor
  }
  if (input.vendor_name !== undefined) next.vendor_name = String(input.vendor_name).trim().slice(0, 40)
  if (input.payer !== undefined) {
    if (input.payer !== 'garage' && input.payer !== 'platform') errors.payer = ['Choose who pays Meta.']
    else next.payer = input.payer
  }
  if (input.quiet_start !== undefined) {
    if (!TIME_RE.test(input.quiet_start)) errors.quiet_start = ['Use a time like 21:00.']
    else next.quiet_start = input.quiet_start
  }
  if (input.quiet_end !== undefined) {
    if (!TIME_RE.test(input.quiet_end)) errors.quiet_end = ['Use a time like 09:00.']
    else next.quiet_end = input.quiet_end
  }
  if (input.frequency_cap_days !== undefined) {
    const n = Number(input.frequency_cap_days)
    if (!Number.isInteger(n) || n < 1 || n > 60) errors.frequency_cap_days = ['Use a whole number of days from 1 to 60.']
    else next.frequency_cap_days = n
  }
  for (const key of ['rate_utility', 'rate_marketing'] as const) {
    if (input[key] === undefined) continue
    const n = Number(input[key])
    if (!Number.isFinite(n) || n < 0 || n > 10) errors[key] = ['Use an amount from 0 to 10 rupees.']
    else next[key] = Math.round(n * 1000) / 1000
  }
  if (input.connected !== undefined) next.connected = !!input.connected
  if (input.connected === false && input.mode === undefined) next.mode = 'tap'
  if (input.mode !== undefined) {
    if (input.mode !== 'tap' && input.mode !== 'api') errors.mode = ['Choose tap-to-send or automatic.']
    else next.mode = input.mode
  }

  const ready = CHECKLIST_KEYS.every((k) => next.checklist[k])
  if (next.connected && !ready) errors.connected = ['Finish the setup checklist before connecting.']
  if (next.mode === 'api' && !next.connected && !errors.connected) {
    errors.mode = ['Connect WhatsApp first, or stay on tap-to-send.']
  }
  if (Object.keys(errors).length) throw badRequest(errors)
  business.whatsapp = next
  return next
}

/* -------------------------------------------------------------- overview */

export function overview(db: Db, business: DbBusiness, month: string, nowMs: number): WaOverview {
  // No month given: the last 30 days, so the counters are never empty on the 1st of a month.
  const { start, end } = month
    ? monthRange(month)
    : { start: dateOf(new Date(nowMs - 30 * DAY_MS).toISOString()), end: dateOf(new Date(nowMs).toISOString()) }
  const counters: WaCounters = { sent: 0, delivered: 0, read: 0, failed: 0, replies: 0, opened: 0 }
  let cost = 0
  const messaged = new Map<number, string>()
  for (const m of mine(db, business)) {
    const date = dateOf(m.scheduled_for ?? m.created_at)
    if (date < start || date > end) continue
    const status = statusNow(m, nowMs)
    if (status === 'opened') counters.opened += 1
    if (status === 'sent' || status === 'delivered' || status === 'read') counters.sent += 1
    if (status === 'delivered' || status === 'read') counters.delivered += 1
    if (status === 'read') counters.read += 1
    if (status === 'failed') counters.failed += 1
    if (replyVisible(m, nowMs)) counters.replies += 1
    if (status !== 'failed' && status !== 'scheduled') cost += m.cost
    if (m.customer_id && status !== 'failed' && status !== 'scheduled') {
      const first = messaged.get(m.customer_id)
      if (!first || date < first) messaged.set(m.customer_id, date)
    }
  }
  // "Returned": customers messaged this month who then had a job card completed.
  let returned = 0
  for (const [customerId, first] of messaged) {
    const came = db.job_cards.some((j) => {
      if (j.business_id !== business.id || j.status !== 'completed' || !j.completed_at) return false
      const vehicle = db.vehicles.find((v) => v.id === j.vehicle_id)
      return vehicle?.customer_id === customerId && dateOf(j.completed_at) >= first && dateOf(j.completed_at) <= end
    })
    if (came) returned += 1
  }
  const unread = mine(db, business).filter((m) => replyVisible(m, nowMs) && !m.reply_read).length
  return {
    month: month || 'last30',
    config: business.whatsapp,
    counters,
    cost_month: Math.round(cost * 100) / 100,
    unread_replies: unread,
    returned,
  }
}

/* ---------------------------------------------------------------- history */

export function listMessages(
  db: Db,
  business: DbBusiness,
  filters: { status: string; search: string; customer: number },
  nowMs: number,
): WaMessage[] {
  const search = filters.search.trim().toLowerCase()
  return mine(db, business)
    .map((m) => messageOut(db, m, nowMs))
    .filter((m) => {
      if (filters.customer && m.customer?.id !== filters.customer) return false
      if (filters.status === 'replied') return !!m.reply
      if (filters.status && filters.status !== 'all' && m.status !== filters.status) return false
      if (!search) return true
      const digits = search.replace(/\D/g, '')
      return (
        (m.customer?.name.toLowerCase().includes(search) ?? false) ||
        (digits.length >= 3 && m.phone.includes(digits)) ||
        m.template_name.toLowerCase().includes(search) ||
        m.text.toLowerCase().includes(search)
      )
    })
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at))
}

/* ------------------------------------------------------- inbox and window */

function lastInboundMs(db: Db, business: DbBusiness, customerId: number, nowMs: number): number | null {
  let last: number | null = null
  for (const m of mine(db, business)) {
    if (m.customer_id !== customerId || !replyVisible(m, nowMs)) continue
    const at = replyAtMs(m)
    if (last === null || at > last) last = at
  }
  return last
}

export function windowOf(db: Db, business: DbBusiness, customerId: number, nowMs: number) {
  const last = lastInboundMs(db, business, customerId, nowMs)
  const closes = last === null ? null : last + DAY_MS
  return { open: closes !== null && nowMs < closes, closes_at: closes === null ? null : new Date(closes).toISOString() }
}

function threadFor(db: Db, business: DbBusiness, customer: DbCustomer, nowMs: number): WaThreadDetail | null {
  const msgs = mine(db, business).filter((m) => m.customer_id === customer.id)
  const events: WaThreadEvent[] = []
  let unread = 0
  let tag: WaReplyTag | null = null
  let lastIn = 0
  let vehicleId: number | null = null
  for (const m of msgs) {
    const status = statusNow(m, nowMs)
    if (status === 'scheduled' || status === 'failed') continue
    events.push({ id: `o${m.id}`, direction: 'out', text: m.text, at: m.scheduled_for ?? m.created_at, status, template_name: m.template_name })
    vehicleId = m.vehicle_id ?? vehicleId
    if (replyVisible(m, nowMs)) {
      const at = replyAtMs(m)
      events.push({ id: `i${m.id}`, direction: 'in', text: m.reply_text, at: new Date(at).toISOString(), tag: m.reply_tag })
      if (!m.reply_read) unread += 1
      if (at > lastIn) {
        lastIn = at
        tag = m.reply_tag
      }
    }
  }
  if (!lastIn) return null
  events.sort((a, b) => a.at.localeCompare(b.at))
  const last = events[events.length - 1]!
  const win = windowOf(db, business, customer.id, nowMs)
  const vehicle = vehicleId ? db.vehicles.find((v) => v.id === vehicleId) : undefined
  return {
    customer: customerRef(customer),
    vehicle: vehicle ? vehicleRef(vehicle) : null,
    last_at: last.at,
    last_text: last.text,
    tag,
    unread,
    window_open: win.open,
    window_closes_at: win.closes_at,
    events,
  }
}

export function listThreads(db: Db, business: DbBusiness, nowMs: number): WaThread[] {
  const ids = new Set(mine(db, business).flatMap((m) => (m.customer_id ? [m.customer_id] : [])))
  const out: WaThread[] = []
  for (const id of ids) {
    const customer = db.customers.find((c) => c.id === id && c.business_id === business.id)
    const detail = customer ? threadFor(db, business, customer, nowMs) : null
    if (detail) {
      const { events: _events, ...thread } = detail
      out.push(thread)
    }
  }
  return out.sort((a, b) => b.last_at.localeCompare(a.last_at))
}

export function threadDetail(db: Db, business: DbBusiness, customerId: number, nowMs: number): WaThreadDetail {
  const customer = db.customers.find((c) => c.id === customerId && c.business_id === business.id)
  if (!customer) throw notFound()
  const detail = threadFor(db, business, customer, nowMs)
  if (!detail) throw notFound()
  return detail
}

export function markThreadRead(db: Db, business: DbBusiness, customerId: number, nowMs: number) {
  for (const m of mine(db, business)) {
    if (m.customer_id === customerId && replyVisible(m, nowMs)) m.reply_read = true
  }
}

/* ------------------------------------------------------------ rules (safety) */

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

export function inQuietHours(config: WaConfig, at: Date) {
  const t = at.getHours() * 60 + at.getMinutes()
  const start = minutes(config.quiet_start)
  const end = minutes(config.quiet_end)
  return start > end ? t >= start || t < end : t >= start && t < end
}

function recentlyMessaged(db: Db, business: DbBusiness, customerId: number, nowMs: number, kinds?: WaKind[]) {
  const since = nowMs - business.whatsapp.frequency_cap_days * DAY_MS
  return mine(db, business).some((m) => {
    if (m.customer_id !== customerId || (kinds && !kinds.includes(m.kind))) return false
    const status = statusNow(m, nowMs)
    return status !== 'failed' && status !== 'scheduled' && new Date(m.created_at).getTime() >= since
  })
}

/* ------------------------------------------------------------------ send */

function resolveRecipient(db: Db, business: DbBusiness, payload: Partial<WaSendPayload>) {
  if (payload.customer_id) {
    const customer = db.customers.find((c) => c.id === payload.customer_id && c.business_id === business.id)
    if (!customer) throw notFound()
    if (customer.do_not_contact) {
      throw badRequest({ customer_id: [`${customer.name} asked not to be contacted. Messages are blocked.`] })
    }
    return { customer, phone: customer.phone }
  }
  const phone = normalizePhone(payload.phone ?? '')
  if (!isValidPhone(phone)) throw badRequest({ phone: ['Enter a 10-digit mobile number.'] })
  const known = db.customers.find((c) => c.business_id === business.id && c.phone === phone)
  if (known?.do_not_contact) throw badRequest({ phone: [`${known.name} asked not to be contacted. Messages are blocked.`] })
  return { customer: known, phone }
}

export function sendMessage(
  db: Db,
  business: DbBusiness,
  user: DbUser,
  payload: Partial<WaSendPayload>,
  nowIso: string,
  opts: { scheduledFor?: string | null; skipChecks?: boolean } = {},
): WaSendResponse {
  const nowMs = new Date(nowIso).getTime()
  const config = business.whatsapp
  const mode = payload.mode === 'api' ? 'api' : 'tap'
  const kind = KINDS.includes(payload.kind as WaKind) ? (payload.kind as WaKind) : 'message'
  const language: MessageLanguage = payload.language === 'ml' ? 'ml' : 'en'
  const text = (payload.text ?? '').trim()
  if (!text) throw badRequest({ text: ['Write a message to send.'] })
  if (text.length > 1000) throw badRequest({ text: ['Keep the message under 1000 characters.'] })
  const { customer, phone } = resolveRecipient(db, business, payload)

  let category: WaCategory = 'utility'
  let templateName = payload.free_form ? 'Free-form message' : 'Message'
  let templateKey: string | null = null
  if (payload.template_key && !payload.free_form) {
    const t = mode === 'api'
      ? approvedTemplate(db, business, payload.template_key, nowMs)
      : db.wa_templates.find((x) => x.business_id === business.id && x.key === payload.template_key)
    if (t) {
      category = t.category
      templateName = t.name
      templateKey = t.key
    }
  }
  if (mode === 'api') {
    if (!config.connected) {
      throw badRequest({ non_field_errors: ['WhatsApp is not connected. Use tap-to-send or connect it under Connection.'] })
    }
    if (payload.free_form) {
      const open = customer ? windowOf(db, business, customer.id, nowMs).open : false
      if (!open) {
        throw badRequest({
          text: ['The 24-hour reply window is closed. Send an approved template instead.'],
        })
      }
    } else if (!templateKey) {
      throw badRequest({ template_key: ['Choose an approved template.'] })
    }
  }

  const warnings: string[] = []
  if (!opts.skipChecks) {
    if (inQuietHours(config, new Date(nowIso))) {
      warnings.push(`Sent during quiet hours (${config.quiet_start} to ${config.quiet_end}). Customers may not like night messages.`)
    }
    if (customer && kind !== 'message' && recentlyMessaged(db, business, customer.id, nowMs, [kind])) {
      warnings.push(`${customer.name} was already sent this kind of message in the last ${config.frequency_cap_days} days.`)
    }
    if (mode === 'api' && category === 'marketing') {
      warnings.push(`Marketing message: costs about ₹${config.rate_marketing.toFixed(2)} each.`)
    }
  }

  db.seq += 1
  const id = db.seq
  const row: DbWaMessage = {
    id,
    business_id: business.id,
    customer_id: customer?.id ?? null,
    phone,
    vehicle_id: payload.vehicle_id ?? null,
    cycle_id: payload.cycle_id ?? null,
    kind,
    template_key: templateKey,
    template_name: templateName,
    language,
    category,
    mode,
    text,
    user_id: user.id,
    created_at: nowIso,
    scheduled_for: opts.scheduledFor ?? null,
    cost: mode === 'api' ? rateOf(config, category) : 0,
    ...(mode === 'api'
      ? simulate(phone, id, kind)
      : { fails: false, failure_reason: '', delivered_after_s: 0, read_after_s: null, reply_after_s: null, reply_text: '', reply_tag: null }),
    reply_read: false,
  }
  db.wa_messages.push(row)
  return { message: messageOut(db, row, nowMs), warnings }
}

/* ------------------------------------------------------------------ bulk */

const SEGMENT_LABEL: Record<WaSegment, string> = {
  overdue: 'Overdue',
  due_7: 'Due in the next 7 days',
  due_30: 'Due in the next 30 days',
  no_visit_12m: 'No service for 12 months',
}

export function segmentLabel(segment: WaSegment) {
  return SEGMENT_LABEL[segment]
}

export interface Matched {
  customer: DbCustomer
  vehicleId: number
  cycleId: number | null
  dueDate: string | null
}

export function matchSegment(db: Db, business: DbBusiness, segment: WaSegment, today: string): Matched[] {
  const found = new Map<number, Matched>()
  const add = (customer: DbCustomer, vehicleId: number, cycleId: number | null, dueDate: string | null) => {
    if (!found.has(customer.id)) found.set(customer.id, { customer, vehicleId, cycleId, dueDate })
  }
  if (segment === 'no_visit_12m') {
    const cutoff = addDaysISO(today, -365)
    for (const s of db.schedules) {
      if (s.business_id !== business.id || (s.last_service_date && s.last_service_date > cutoff)) continue
      const vehicle = db.vehicles.find((v) => v.id === s.vehicle_id)
      const customer = vehicle ? db.customers.find((c) => c.id === vehicle.customer_id) : undefined
      if (vehicle && customer) add(customer, vehicle.id, null, s.next_due_date)
    }
    return [...found.values()]
  }
  const limit = segment === 'overdue' ? addDaysISO(today, -1) : addDaysISO(today, segment === 'due_7' ? 7 : 30)
  for (const cycle of db.cycles) {
    if (cycle.business_id !== business.id || cycle.status !== 'open') continue
    const inRange = segment === 'overdue' ? cycle.due_date <= limit : cycle.due_date >= today && cycle.due_date <= limit
    if (!inRange) continue
    const { vehicle, customer } = cycleContext(db, cycle)
    add(customer, vehicle.id, cycle.id, cycle.due_date)
  }
  return [...found.values()].sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
}

export function bulkPreview(
  db: Db,
  business: DbBusiness,
  params: { segment: WaSegment; template_key: string; language: MessageLanguage },
  today: string,
  nowMs: number,
): WaBulkPreview & { sendable: number; all: WaBulkRecipient[] } {
  if (!SEGMENTS.includes(params.segment)) throw badRequest({ segment: ['Choose a group.'] })
  const template = db.wa_templates.find((t) => t.business_id === business.id && t.key === params.template_key)
  if (!template) throw badRequest({ template_key: ['Choose a template.'] })
  const matched = matchSegment(db, business, params.segment, today)
  const text = templateText(business, template, params.language)
  let dnc = 0
  let recent = 0
  const all: WaBulkRecipient[] = []
  for (const m of matched) {
    if (m.customer.do_not_contact) {
      dnc += 1
      continue
    }
    if (recentlyMessaged(db, business, m.customer.id, nowMs)) {
      recent += 1
      continue
    }
    const vehicle = db.vehicles.find((v) => v.id === m.vehicleId)
    all.push({
      customer: customerRef(m.customer),
      vehicle: vehicle ? vehicleRef(vehicle) : null,
      cycle_id: m.cycleId,
      due_date: m.dueDate,
      text: renderTemplate(text, {
        customerName: m.customer.name,
        vehicle,
        dueDate: m.dueDate,
        garageName: business.name,
        garagePhone: formatPhone(business.phone),
      }),
    })
  }
  const perMessage = rateOf(business.whatsapp, template.category)
  return {
    segment: params.segment,
    total_matching: matched.length,
    recipients: all.slice(0, 100),
    excluded: { do_not_contact: dnc, recently_messaged: recent },
    category: template.category,
    per_message: perMessage,
    cost: Math.round(all.length * perMessage * 100) / 100,
    sendable: all.length,
    all,
  }
}

export function bulkSend(
  db: Db,
  business: DbBusiness,
  user: DbUser,
  payload: Partial<WaBulkSendPayload>,
  today: string,
  nowIso: string,
): WaBulkSendResult {
  const nowMs = new Date(nowIso).getTime()
  if (!business.whatsapp.connected || business.whatsapp.mode !== 'api') {
    throw badRequest({ non_field_errors: ['Automatic sending is off. Switch to Automatic under Connection, or send with tap-to-send.'] })
  }
  const language: MessageLanguage = payload.language === 'ml' ? 'ml' : 'en'
  const template = approvedTemplate(db, business, payload.template_key ?? null, nowMs)
  const preview = bulkPreview(db, business, { segment: payload.segment as WaSegment, template_key: template.key, language }, today, nowMs)
  if (preview.sendable === 0) throw badRequest({ non_field_errors: ['No one is left to send to in this group.'] })
  if (preview.sendable > business.whatsapp.daily_limit) {
    throw badRequest({
      non_field_errors: [`Your daily sending limit is ${business.whatsapp.daily_limit}. Send this group in smaller parts.`],
    })
  }
  let scheduledFor: string | null = null
  if (payload.when === 'tomorrow') {
    const d = new Date(nowMs + DAY_MS)
    d.setHours(10, 0, 0, 0)
    scheduledFor = d.toISOString()
  }
  for (const r of preview.all) {
    sendMessage(
      db,
      business,
      user,
      {
        customer_id: r.customer.id,
        vehicle_id: r.vehicle?.id ?? null,
        cycle_id: r.cycle_id,
        kind: template.kind,
        template_key: template.key,
        language,
        text: r.text,
        mode: 'api',
      },
      nowIso,
      { scheduledFor, skipChecks: true },
    )
  }
  return {
    created: scheduledFor ? 0 : preview.sendable,
    scheduled: scheduledFor ? preview.sendable : 0,
    skipped: preview.excluded.do_not_contact + preview.excluded.recently_messaged,
  }
}

/* ---------------------------------------------------- automatic-message rules */

export function listEvents(db: Db, business: DbBusiness, today: string, nowMs: number): WaEventRule[] {
  const cfg = business.wa_events
  const counts: Record<WaEventKey, number> = {
    reminder_before_due: 0,
    thank_you_after_service: 0,
    missed_booking: 0,
    no_reply_call_task: 0,
    seasonal_offer: 0,
  }
  const reachable = (c: DbCustomer) => !c.do_not_contact

  for (const cycle of db.cycles) {
    if (cycle.business_id !== business.id) continue
    const { customer } = cycleContext(db, cycle)
    if (!reachable(customer)) continue
    if (cycle.status === 'open' && cycle.due_date <= addDaysISO(today, cfg.reminder_before_due.days)) {
      if (!recentlyMessaged(db, business, customer.id, nowMs, ['due_reminder'])) counts.reminder_before_due += 1
    }
    if (cycle.status === 'booked' && cycle.booked_date && cycle.booked_date < today) {
      if (diffDays(today, cycle.booked_date) >= cfg.missed_booking.days) counts.missed_booking += 1
    }
  }
  for (const job of db.job_cards) {
    if (job.business_id !== business.id || job.status !== 'completed' || !job.completed_at) continue
    if (dateOf(job.completed_at) !== today) continue
    const vehicle = db.vehicles.find((v) => v.id === job.vehicle_id)
    const customer = vehicle ? db.customers.find((c) => c.id === vehicle.customer_id) : undefined
    if (customer && reachable(customer) && !mine(db, business).some((m) => m.customer_id === customer.id && m.kind === 'thank_you' && dateOf(m.created_at) === today)) {
      counts.thank_you_after_service += 1
    }
  }
  const quiet = new Set<number>()
  for (const m of mine(db, business)) {
    if (!m.customer_id || quiet.has(m.customer_id)) continue
    const status = statusNow(m, nowMs)
    if (status === 'failed' || status === 'scheduled' || replyVisible(m, nowMs)) continue
    if (nowMs - new Date(m.created_at).getTime() >= cfg.no_reply_call_task.days * DAY_MS) quiet.add(m.customer_id)
  }
  counts.no_reply_call_task = quiet.size
  counts.seasonal_offer = db.customers.filter((c) => c.business_id === business.id && reachable(c)).length

  return WA_EVENT_ORDER.map((key) => ({
    key,
    title: WA_EVENT_META[key].title,
    description: WA_EVENT_META[key].description,
    enabled: cfg[key].enabled,
    days: cfg[key].days,
    template_key: cfg[key].template_key,
    upcoming: counts[key],
  }))
}

export function patchEvent(
  db: Db,
  business: DbBusiness,
  key: string,
  input: { enabled?: boolean; days?: number; template_key?: string | null },
) {
  if (!WA_EVENT_ORDER.includes(key as WaEventKey)) throw notFound()
  const rule = business.wa_events[key as WaEventKey]
  if (input.days !== undefined) {
    const n = Number(input.days)
    if (!Number.isInteger(n) || n < 0 || n > 60) throw badRequest({ days: ['Use a whole number of days from 0 to 60.'] })
    rule.days = n
  }
  if (input.template_key !== undefined) {
    if (key === 'no_reply_call_task') throw badRequest({ template_key: ['This rule does not send a message.'] })
    const t = db.wa_templates.find((x) => x.business_id === business.id && x.key === input.template_key)
    if (!t) throw badRequest({ template_key: ['Choose a template.'] })
    rule.template_key = t.key
  }
  if (input.enabled !== undefined) rule.enabled = !!input.enabled
}

/* ---------------------------------------------------------------- Today chip */

export function todayChips(db: Db, business: DbBusiness, nowMs: number): Map<number, TodayWhatsApp> {
  const since = nowMs - 30 * DAY_MS
  const latest = new Map<number, DbWaMessage>()
  for (const m of mine(db, business)) {
    if (!m.customer_id || new Date(m.created_at).getTime() < since) continue
    const status = statusNow(m, nowMs)
    if (status === 'failed' || status === 'scheduled') continue
    const prev = latest.get(m.customer_id)
    if (!prev || m.created_at > prev.created_at) latest.set(m.customer_id, m)
  }
  const out = new Map<number, TodayWhatsApp>()
  for (const [customerId, m] of latest) {
    out.set(customerId, {
      status: statusNow(m, nowMs),
      mode: m.mode,
      sent_at: m.created_at,
      replied: replyVisible(m, nowMs),
      tag: replyVisible(m, nowMs) ? m.reply_tag : null,
    })
  }
  return out
}

