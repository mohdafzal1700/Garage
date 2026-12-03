/**
 * Voice module of the demo backend: one-way automated calls (a prepared message in the owner's
 * voice, press 1 to book, press 9 to stop), the call log, scripts, phone setup, and a rule-based
 * test of the later two-way conversation. No real call is placed. Each call gets an outcome when it
 * is created (see `simulateCall`) that is revealed as real time passes.
 */
import { format } from 'date-fns'
import type {
  CustomerRef,
  MessageLanguage,
  TodayVoice,
  VoiceCall,
  VoiceCampaignPayload,
  VoiceCampaignPreview,
  VoiceCampaignRecipient,
  VoiceCampaignResult,
  VoiceChatPayload,
  VoiceChatReply,
  VoiceChatTool,
  VoiceConfig,
  VoiceCounters,
  VoiceOutcome,
  VoiceOverview,
  VoiceScript,
  VoiceScriptPayload,
  VoiceStatus,
  WaSegment,
} from '@/lib/api/types'
import { addDaysISO, dateOf, parseISODate } from '@/lib/dates'
import { formatPhone } from '@/lib/format'
import { vehicleLabel } from '@/lib/vehicle'
import { renderTemplate } from '@/lib/whatsapp'
import { HttpError, badRequest, notFound } from './rules'
import type { Db, DbBusiness, DbCustomer, DbUser, DbVoiceCall, DbVoiceScript, DbWaMessage } from './schema'
import { customerRef, vehicleRef } from './serialize'
import { matchSegment, sendMessage, simulate as simulateWhatsApp, statusNow as waStatusNow, templateText } from './whatsapp'

const DAY_MS = 86_400_000
const SEGMENTS: WaSegment[] = ['overdue', 'due_7', 'due_30', 'no_visit_12m']
const RETRY_AFTER_MS = 3 * 3_600_000

/* ----------------------------------------------------------------- defaults */

export function defaultVoiceConfig(ownerName = 'Suresh Menon'): VoiceConfig {
  return {
    connected: true,
    provider_name: 'Exotel (demo)',
    caller_number: '8047201234',
    owner_voice: 'recorded',
    consent: true,
    consent_by: ownerName,
    consent_at: new Date(Date.now() - 20 * DAY_MS).toISOString(),
    whatsapp_fallback: true,
    max_retries: 1,
    calling_start: '09:00',
    calling_end: '21:00',
    enforce_hours: true,
    concurrent_calls: 2,
    rate_per_minute: 0.8,
    rate_unanswered: 0.2,
    checklist: { kyc: true, number: true, consent: true, scripts: true, test_call: true },
    ai: { enabled: false, checklist: { benchmark: false, flows: false, recording_consent: false, handover: true } },
  }
}

type ScriptSeed = Pick<DbVoiceScript, 'key' | 'name' | 'text_en' | 'text_ml' | 'system'>

// Please have a native speaker review the Malayalam before it is used with customers.
export const DEFAULT_SCRIPTS: ScriptSeed[] = [
  {
    key: 'service_due',
    name: 'Service due',
    system: true,
    text_en:
      'Hello {customer}, this is {garage}. Your {vehicle} is due for service on {due_date}. Press 1 to book a slot, or press 9 if you do not want these calls.',
    text_ml:
      'നമസ്കാരം {customer}, {garage}-ൽ നിന്നാണ്. നിങ്ങളുടെ {vehicle} സർവീസ് {due_date}-ന് ചെയ്യേണ്ടതാണ്. ബുക്ക് ചെയ്യാൻ 1 അമർത്തുക. ഇനി വിളിക്കേണ്ടതില്ലെങ്കിൽ 9 അമർത്തുക.',
  },
  {
    key: 'missed_booking',
    name: 'Missed booking',
    system: false,
    text_en:
      'Hello {customer}, this is {garage}. We missed you for your {vehicle} service. Press 1 and we will book a new day, or press 9 to stop these calls.',
    text_ml:
      'നമസ്കാരം {customer}, {garage}-ൽ നിന്നാണ്. {vehicle} സർവീസിനായി നിങ്ങളെ കണ്ടില്ല. പുതിയ ദിവസം ബുക്ക് ചെയ്യാൻ 1 അമർത്തുക. ഇനി വിളിക്കേണ്ടതില്ലെങ്കിൽ 9 അമർത്തുക.',
  },
  {
    key: 'monsoon_offer',
    name: 'Monsoon check-up',
    system: false,
    text_en:
      'Hello {customer}, this is {garage}. The monsoon is here. Wipers, tyres and brakes keep you safe on wet roads. Press 1 to book a monsoon check-up, or press 9 to stop these calls.',
    text_ml:
      'നമസ്കാരം {customer}, {garage}-ൽ നിന്നാണ്. മഴക്കാലമായി. നനഞ്ഞ റോഡിൽ വൈപ്പർ, ടയർ, ബ്രേക്ക് എന്നിവ സുരക്ഷ നൽകുന്നു. മൺസൂൺ ചെക്ക്-അപ്പ് ബുക്ക് ചെയ്യാൻ 1 അമർത്തുക. വിളിക്കേണ്ടതില്ലെങ്കിൽ 9 അമർത്തുക.',
  },
]

/* --------------------------------------------------------------- simulation */

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

type Simulation = Pick<DbVoiceCall, 'result' | 'ring_s' | 'talk_s' | 'key'>

export function simulateCall(phone: string, id: number): Simulation {
  const h = hash(`call:${phone}:${id}`)
  const r = (n: number, shift: number) => (h >>> shift) % n
  const roll = r(100, 0)
  const result: Simulation['result'] = roll < 56 ? 'answered' : roll < 80 ? 'no_answer' : roll < 92 ? 'busy' : 'failed'
  const keyRoll = r(100, 15)
  return {
    result,
    ring_s: 6 + r(14, 5),
    talk_s: result === 'answered' ? 14 + r(26, 9) : 0,
    key: result === 'answered' ? (keyRoll < 38 ? '1' : keyRoll < 44 ? '9' : null) : null,
  }
}

const startMs = (c: DbVoiceCall) => new Date(c.scheduled_for ?? c.created_at).getTime()

export function callStatusNow(c: DbVoiceCall, nowMs: number): VoiceStatus {
  const start = startMs(c)
  if (nowMs < start) return 'scheduled'
  const elapsed = (nowMs - start) / 1000
  if (elapsed < c.ring_s) return 'ringing'
  if (c.result === 'answered') return elapsed < c.ring_s + c.talk_s ? 'in_call' : 'answered'
  return c.result
}

function costOf(c: DbVoiceCall, status: VoiceStatus): number {
  if (status === 'answered') return Math.max(1, Math.ceil(c.talk_s / 60)) * c.rate_min
  if (status === 'no_answer' || status === 'busy') return c.rate_unanswered
  return 0
}

const outcomeOf = (c: DbVoiceCall, status: VoiceStatus): VoiceOutcome =>
  status !== 'answered' ? 'none' : c.key === '1' ? 'booking_requested' : c.key === '9' ? 'opted_out' : 'listened'

/* -------------------------------------------------------------- serializers */

const mine = (db: Db, business: DbBusiness) => db.voice_calls.filter((c) => c.business_id === business.id)

export function callOut(db: Db, c: DbVoiceCall, nowMs: number): VoiceCall {
  const customer = c.customer_id ? db.customers.find((x) => x.id === c.customer_id) : undefined
  const vehicle = c.vehicle_id ? db.vehicles.find((v) => v.id === c.vehicle_id) : undefined
  const cycle = c.cycle_id ? db.cycles.find((x) => x.id === c.cycle_id) : undefined
  const user = db.users.find((u) => u.id === c.user_id)
  const status = callStatusNow(c, nowMs)
  let fallback: VoiceCall['fallback'] = 'none'
  if (c.fallback_message_id) {
    const wa = db.wa_messages.find((m) => m.id === c.fallback_message_id)
    fallback = wa && waStatusNow(wa, nowMs) !== 'scheduled' ? 'sent' : 'pending'
  }
  const answered = status === 'answered'
  return {
    id: c.id,
    customer: customer ? customerRef(customer) : null,
    phone: c.phone,
    vehicle: vehicle ? vehicleRef(vehicle) : null,
    cycle: cycle ? { id: cycle.id, due_date: cycle.due_date, status: cycle.status, booked_date: cycle.booked_date } : null,
    script_name: c.script_name,
    language: c.language,
    status,
    key: answered ? c.key : null,
    outcome: outcomeOf(c, status),
    duration_s: answered ? c.talk_s : 0,
    cost: Math.round(costOf(c, status) * 1000) / 1000,
    started_at: c.scheduled_for ?? c.created_at,
    attempt: c.attempt,
    fallback,
    user_name: user?.full_name ?? 'System',
  }
}

/** Someone who pressed 9 is added to "do not contact", as the plan requires. */
export function settleVoice(db: Db, business: DbBusiness, nowMs: number) {
  for (const c of mine(db, business)) {
    if (c.key !== '9' || !c.customer_id || callStatusNow(c, nowMs) !== 'answered') continue
    const customer = db.customers.find((x) => x.id === c.customer_id)
    if (customer && !customer.do_not_contact) {
      customer.do_not_contact = true
      customer.contact_permission_note = `Pressed 9 on a reminder call (${dateOf(new Date(startMs(c)).toISOString())})`
    }
  }
}

/* ------------------------------------------------------------------ overview */

export function overview(db: Db, business: DbBusiness, nowMs: number): VoiceOverview {
  const since = nowMs - 30 * DAY_MS
  const counters: VoiceCounters = { placed: 0, answered: 0, pressed_1: 0, opted_out: 0, no_answer: 0, fallback_sent: 0 }
  let cost = 0
  let waiting = 0
  for (const c of mine(db, business)) {
    if (startMs(c) < since) continue
    const out = callOut(db, c, nowMs)
    if (out.status === 'scheduled') continue
    counters.placed += 1
    if (out.status === 'answered' || out.status === 'in_call') counters.answered += 1
    if (out.key === '1') {
      counters.pressed_1 += 1
      if (out.cycle?.status === 'open') waiting += 1
    }
    if (out.key === '9') counters.opted_out += 1
    if (out.status === 'no_answer' || out.status === 'busy') counters.no_answer += 1
    if (out.fallback === 'sent') counters.fallback_sent += 1
    cost += out.cost
  }
  return {
    config: business.voice,
    counters,
    cost_month: Math.round(cost * 100) / 100,
    answer_rate: counters.placed ? Math.round((counters.answered / counters.placed) * 100) : 0,
    booking_requests: waiting,
  }
}

export function listCalls(
  db: Db,
  business: DbBusiness,
  filters: { status: string; search: string },
  nowMs: number,
): VoiceCall[] {
  const search = filters.search.trim().toLowerCase()
  return mine(db, business)
    .map((c) => callOut(db, c, nowMs))
    .filter((c) => {
      if (filters.status === 'booking' && c.key !== '1') return false
      if (filters.status === 'opted_out' && c.key !== '9') return false
      if (filters.status === 'answered' && c.status !== 'answered') return false
      if (filters.status === 'unanswered' && c.status !== 'no_answer' && c.status !== 'busy' && c.status !== 'failed') return false
      if (filters.status === 'scheduled' && c.status !== 'scheduled') return false
      if (!search) return true
      const digits = search.replace(/\D/g, '')
      return (
        (c.customer?.name.toLowerCase().includes(search) ?? false) ||
        (digits.length >= 3 && c.phone.includes(digits)) ||
        c.script_name.toLowerCase().includes(search)
      )
    })
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
}

export function todayVoiceChips(db: Db, business: DbBusiness, nowMs: number): Map<number, TodayVoice> {
  const since = nowMs - 30 * DAY_MS
  const latest = new Map<number, DbVoiceCall>()
  for (const c of mine(db, business)) {
    if (!c.customer_id || startMs(c) < since || callStatusNow(c, nowMs) === 'scheduled') continue
    const prev = latest.get(c.customer_id)
    if (!prev || startMs(c) > startMs(prev)) latest.set(c.customer_id, c)
  }
  const out = new Map<number, TodayVoice>()
  for (const [customerId, c] of latest) {
    const v = callOut(db, c, nowMs)
    out.set(customerId, { status: v.status, key: v.key, outcome: v.outcome, at: v.started_at })
  }
  return out
}

/* ------------------------------------------------------------------ scripts */

const secondsOf = (text: string) => Math.max(5, Math.round(text.length / 14))

export function listScripts(db: Db, business: DbBusiness, nowMs: number): VoiceScript[] {
  const since = nowMs - 30 * DAY_MS
  return db.voice_scripts
    .filter((s) => s.business_id === business.id)
    .map((s) => ({
      id: s.id,
      key: s.key,
      name: s.name,
      text_en: s.text_en,
      text_ml: s.text_ml,
      system: s.system,
      seconds_est: secondsOf(s.text_en),
      uses_30d: mine(db, business).filter((c) => c.script_key === s.key && startMs(c) >= since && c.attempt === 1).length,
    }))
}

function validateScript(input: Partial<VoiceScriptPayload>): VoiceScriptPayload {
  const errors: Record<string, string[]> = {}
  const name = (input.name ?? '').trim()
  const en = (input.text_en ?? '').trim()
  const ml = (input.text_ml ?? '').trim()
  if (!name) errors.name = ['Give the script a name.']
  else if (name.length > 60) errors.name = ['Keep the name under 60 characters.']
  if (!en) errors.text_en = ['Write the message in English.']
  else if (en.length > 600) errors.text_en = ['Keep the call under about 40 seconds (600 characters).']
  else if (!/\b1\b/.test(en) || !/\b9\b/.test(en)) errors.text_en = ['Tell the listener to press 1 to book and 9 to stop the calls.']
  if (ml.length > 700) errors.text_ml = ['Keep the call under about 40 seconds.']
  if (Object.keys(errors).length) throw badRequest(errors)
  return { name, text_en: en, text_ml: ml }
}

export function createScript(db: Db, business: DbBusiness, input: Partial<VoiceScriptPayload>, nowIso: string): DbVoiceScript {
  const data = validateScript(input)
  const base = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'script'
  let key = base
  for (let n = 2; db.voice_scripts.some((s) => s.business_id === business.id && s.key === key); n++) key = `${base}_${n}`
  db.seq += 1
  const row: DbVoiceScript = { id: db.seq, business_id: business.id, key, ...data, system: false, created_at: nowIso }
  db.voice_scripts.push(row)
  return row
}

export function updateScript(db: Db, business: DbBusiness, id: number, input: Partial<VoiceScriptPayload>): DbVoiceScript {
  const row = db.voice_scripts.find((s) => s.id === id && s.business_id === business.id)
  if (!row) throw notFound()
  const data = validateScript({ name: input.name ?? row.name, text_en: input.text_en ?? row.text_en, text_ml: input.text_ml ?? row.text_ml })
  Object.assign(row, data)
  return row
}

/* ------------------------------------------------------------------- config */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const CHECK_KEYS = ['kyc', 'number', 'consent', 'scripts', 'test_call'] as const
const AI_KEYS = ['benchmark', 'flows', 'recording_consent', 'handover'] as const

export function patchVoiceConfig(business: DbBusiness, input: Partial<VoiceConfig>, nowIso: string): VoiceConfig {
  const c = business.voice
  const errors: Record<string, string[]> = {}
  const next: VoiceConfig = { ...c, checklist: { ...c.checklist }, ai: { ...c.ai, checklist: { ...c.ai.checklist } } }

  if (input.checklist) for (const k of CHECK_KEYS) if (typeof input.checklist[k] === 'boolean') next.checklist[k] = input.checklist[k]
  if (input.ai?.checklist) for (const k of AI_KEYS) if (typeof input.ai.checklist[k] === 'boolean') next.ai.checklist[k] = input.ai.checklist[k]
  if (input.provider_name !== undefined) next.provider_name = String(input.provider_name).trim().slice(0, 40)
  if (input.caller_number !== undefined) {
    const digits = String(input.caller_number).replace(/\D/g, '').slice(-10)
    if (digits.length !== 10) errors.caller_number = ['Enter the 10-digit number the calls come from.']
    else next.caller_number = digits
  }
  if (input.owner_voice !== undefined) {
    if (!['recorded', 'generated', 'none'].includes(input.owner_voice)) errors.owner_voice = ['Choose recorded, generated or none.']
    else next.owner_voice = input.owner_voice
  }
  if (input.consent !== undefined) {
    next.consent = !!input.consent
    next.consent_at = next.consent ? (c.consent ? c.consent_at : nowIso) : null
    next.checklist.consent = next.consent
    // Withdrawing consent switches calling off straight away.
    if (!next.consent) next.connected = false
  }
  if (input.consent_by !== undefined) next.consent_by = String(input.consent_by).trim().slice(0, 60)
  if (next.consent && !next.consent_by) errors.consent_by = ['Write the name of the person whose voice is used.']
  if (input.whatsapp_fallback !== undefined) next.whatsapp_fallback = !!input.whatsapp_fallback
  if (input.enforce_hours !== undefined) next.enforce_hours = !!input.enforce_hours
  if (input.max_retries !== undefined) {
    const n = Number(input.max_retries)
    if (n !== 0 && n !== 1) errors.max_retries = ['Use 0 or 1 retries.']
    else next.max_retries = n
  }
  for (const key of ['calling_start', 'calling_end'] as const) {
    if (input[key] === undefined) continue
    if (!TIME_RE.test(input[key])) errors[key] = ['Use a time like 09:00.']
    else next[key] = input[key]
  }
  if (input.concurrent_calls !== undefined) {
    const n = Number(input.concurrent_calls)
    if (!Number.isInteger(n) || n < 1 || n > 20) errors.concurrent_calls = ['Use a whole number from 1 to 20.']
    else next.concurrent_calls = n
  }
  for (const key of ['rate_per_minute', 'rate_unanswered'] as const) {
    if (input[key] === undefined) continue
    const n = Number(input[key])
    if (!Number.isFinite(n) || n < 0 || n > 20) errors[key] = ['Use an amount from 0 to 20 rupees.']
    else next[key] = Math.round(n * 1000) / 1000
  }
  if (input.connected !== undefined) next.connected = !!input.connected
  if (input.ai?.enabled !== undefined) next.ai.enabled = !!input.ai.enabled

  if (next.connected && !CHECK_KEYS.every((k) => next.checklist[k])) errors.connected = ['Finish the phone setup checklist before connecting.']
  if (next.ai.enabled && !(next.connected && AI_KEYS.every((k) => next.ai.checklist[k]))) {
    errors.ai = ['AI conversation needs a connected phone and every item in its readiness list.']
  }
  if (Object.keys(errors).length) throw badRequest(errors)
  business.voice = next
  return next
}

/* ----------------------------------------------------------------- campaign */

const hhmm = (d: Date) => d.getHours() * 60 + d.getMinutes()
const minutesOf = (s: string) => {
  const [h, m] = s.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
export const withinCallingHours = (config: VoiceConfig, at: Date) => {
  const t = hhmm(at)
  return t >= minutesOf(config.calling_start) && t < minutesOf(config.calling_end)
}

function recentlyCalled(db: Db, business: DbBusiness, customerId: number, nowMs: number) {
  const since = nowMs - business.whatsapp.frequency_cap_days * DAY_MS
  return mine(db, business).some((c) => {
    if (c.customer_id !== customerId || c.attempt !== 1) return false
    const status = callStatusNow(c, nowMs)
    return status !== 'scheduled' && status !== 'failed' && startMs(c) >= since
  })
}

function scriptText(business: DbBusiness, s: DbVoiceScript, lang: MessageLanguage) {
  void business
  return lang === 'ml' ? s.text_ml || s.text_en : s.text_en
}

function recipientsFor(db: Db, business: DbBusiness, segment: WaSegment, scriptKey: string, lang: MessageLanguage, today: string, nowMs: number) {
  if (!SEGMENTS.includes(segment)) throw badRequest({ segment: ['Choose a group.'] })
  const script = db.voice_scripts.find((s) => s.business_id === business.id && s.key === scriptKey)
  if (!script) throw badRequest({ script_key: ['Choose a script.'] })
  const text = scriptText(business, script, lang)
  const matched = matchSegment(db, business, segment, today)
  let dnc = 0
  let recent = 0
  const all: VoiceCampaignRecipient[] = []
  for (const m of matched) {
    if (m.customer.do_not_contact) {
      dnc += 1
      continue
    }
    if (recentlyCalled(db, business, m.customer.id, nowMs)) {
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
  return { script, matched: matched.length, dnc, recent, all }
}

export function campaignPreview(
  db: Db,
  business: DbBusiness,
  params: { segment: WaSegment; script_key: string; language: MessageLanguage },
  today: string,
  nowMs: number,
): VoiceCampaignPreview {
  const r = recipientsFor(db, business, params.segment, params.script_key, params.language, today, nowMs)
  const cfg = business.voice
  const answered = Math.round(r.all.length * 0.55)
  const unanswered = r.all.length - answered
  const callsCost = answered * cfg.rate_per_minute + unanswered * cfg.rate_unanswered
  const waLive = business.whatsapp.connected && business.whatsapp.mode === 'api'
  const fallbackCost = cfg.whatsapp_fallback && waLive ? unanswered * business.whatsapp.rate_utility : 0
  return {
    segment: params.segment,
    total_matching: r.matched,
    sendable: r.all.length,
    excluded: { do_not_contact: r.dnc, recently_called: r.recent },
    recipients: r.all.slice(0, 50),
    seconds_est: secondsOf(scriptText(business, r.script, params.language)),
    estimate: {
      answered,
      calls_cost: Math.round(callsCost * 100) / 100,
      fallback_cost: Math.round(fallbackCost * 100) / 100,
      total: Math.round((callsCost + fallbackCost) * 100) / 100,
    },
  }
}

export function campaignStart(
  db: Db,
  business: DbBusiness,
  user: DbUser,
  payload: Partial<VoiceCampaignPayload>,
  today: string,
  nowIso: string,
): VoiceCampaignResult {
  const cfg = business.voice
  const nowMs = new Date(nowIso).getTime()
  if (!cfg.connected) throw badRequest({ non_field_errors: ['The phone line is not connected. Finish the setup under Phone setup.'] })
  if (!cfg.consent) throw badRequest({ non_field_errors: ['The voice owner’s consent is missing. Add it under Scripts and voice.'] })
  const language: MessageLanguage = payload.language === 'ml' ? 'ml' : 'en'
  const when = payload.when === 'tomorrow' ? 'tomorrow' : 'now'
  if (when === 'now' && cfg.enforce_hours && !withinCallingHours(cfg, new Date(nowIso))) {
    throw badRequest({
      non_field_errors: [
        `Calls are allowed only between ${cfg.calling_start} and ${cfg.calling_end}. Choose “Tomorrow 10 AM”, or change the hours under Phone setup.`,
      ],
    })
  }
  const r = recipientsFor(db, business, payload.segment as WaSegment, payload.script_key ?? '', language, today, nowMs)
  if (r.all.length === 0) throw badRequest({ non_field_errors: ['No one is left to call in this group.'] })
  if (r.all.length > 200) throw badRequest({ non_field_errors: ['Call up to 200 people at a time. Send this group in smaller parts.'] })

  db.seq += 1
  const campaignId = db.seq
  let base = nowMs
  if (when === 'tomorrow') {
    const d = new Date(nowMs + DAY_MS)
    d.setHours(10, 0, 0, 0)
    base = d.getTime()
  }
  const waLive = cfg.whatsapp_fallback && business.whatsapp.connected && business.whatsapp.mode === 'api'
  let started = 0
  let scheduled = 0

  r.all.forEach((rec, index) => {
    const phone = rec.customer.phone
    // Calls go out in batches, as many at once as the line allows.
    const offsetMs = Math.floor(index / cfg.concurrent_calls) * 30_000
    const attemptStart = base + offsetMs
    const make = (attempt: number, startAt: number): DbVoiceCall => {
      db.seq += 1
      const row: DbVoiceCall = {
        id: db.seq,
        business_id: business.id,
        campaign_id: campaignId,
        customer_id: rec.customer.id,
        vehicle_id: rec.vehicle?.id ?? null,
        cycle_id: rec.cycle_id,
        phone,
        script_key: r.script.key,
        script_name: r.script.name,
        language,
        user_id: user.id,
        created_at: nowIso,
        scheduled_for: startAt > nowMs + 1000 ? new Date(startAt).toISOString() : null,
        attempt,
        ...simulateCall(phone, db.seq),
        rate_min: cfg.rate_per_minute,
        rate_unanswered: cfg.rate_unanswered,
        fallback_message_id: null,
      }
      db.voice_calls.push(row)
      return row
    }
    let last = make(1, attemptStart)
    if ((last.result === 'no_answer' || last.result === 'busy') && cfg.max_retries >= 1) last = make(2, attemptStart + RETRY_AFTER_MS)
    if (last.result !== 'answered' && waLive) {
      const tpl = db.wa_templates.find((t) => t.business_id === business.id && t.key === 'tried_to_call')
      if (tpl) {
        try {
          const text = renderTemplate(templateText(business, tpl, language), {
            customerName: rec.customer.name,
            vehicle: rec.vehicle ? db.vehicles.find((v) => v.id === rec.vehicle?.id) : undefined,
            dueDate: rec.due_date,
            garageName: business.name,
            garagePhone: formatPhone(business.phone),
          })
          const sent = sendMessage(
            db,
            business,
            user,
            {
              customer_id: rec.customer.id,
              vehicle_id: rec.vehicle?.id ?? null,
              cycle_id: rec.cycle_id,
              kind: 'followup',
              template_key: tpl.key,
              language,
              text,
              mode: 'api',
            },
            nowIso,
            { scheduledFor: new Date(startMs(last) + (last.ring_s + 25) * 1000).toISOString(), skipChecks: true },
          )
          last.fallback_message_id = sent.message.id
        } catch (err) {
          if (!(err instanceof HttpError)) throw err
        }
      }
    }
    if (when === 'tomorrow') scheduled += 1
    else started += 1
  })
  return { calls: started, scheduled, skipped: r.dnc + r.recent }
}

/* ----------------------------------------------------- two-way test (rules) */

const SLOT_TIMES = ['10 AM', '11 AM', '4 PM']

/**
 * A scripted stand-in for the later AI conversation: it answers only from the customer's record
 * and a few fixed tools, never invents a price, and hands over to a person after two misses.
 * It exists to try the flow and the wording. It is not a language model.
 */
export function converse(db: Db, business: DbBusiness, payload: Partial<VoiceChatPayload>, today: string): VoiceChatReply {
  const text = (payload.text ?? '').trim()
  if (!text) throw badRequest({ text: ['Say or type something.'] })
  const ml = payload.language === 'ml'
  const customer: DbCustomer | undefined = payload.customer_id
    ? db.customers.find((c) => c.id === payload.customer_id && c.business_id === business.id)
    : undefined
  const vehicle = customer ? db.vehicles.find((v) => v.customer_id === customer.id) : undefined
  const schedule = vehicle ? db.schedules.find((s) => s.vehicle_id === vehicle.id) : undefined
  const due = schedule?.next_due_date ?? null
  const t = text.toLowerCase()
  const has = (...words: string[]) => words.some((w) => t.includes(w))
  const tools: VoiceChatTool[] = []
  const misses = payload.context?.misses ?? 0
  const offered = payload.context?.offered_slot ?? null
  const dayLabel = (iso: string) => format(parseISODate(iso), 'EEEE, d MMM')
  const reply = (en: string, ml_: string, intent: string, extra: Partial<VoiceChatReply> = {}): VoiceChatReply => ({
    reply: ml ? ml_ : en,
    intent,
    confident: intent !== 'unknown',
    tools,
    handover: false,
    offered_slot: null,
    misses: 0,
    ...extra,
  })
  const callback = (reason: string) => {
    tools.push({ name: 'create_callback', args: `reason: ${reason}`, result: 'callback task added to Today (test only)' })
  }

  if (has('stop', "don't call", 'do not call', 'dont call', 'venda', 'vendaa', 'വേണ്ട')) {
    tools.push({ name: 'opt_out', args: customer ? customer.name : 'caller', result: 'marked do not contact (test only)' })
    return reply('Understood. We will not call you again. Thank you.', 'ശരി. ഇനി വിളിക്കില്ല. നന്ദി.', 'opt_out')
  }
  if (has('call me', 'human', 'owner', 'manager', 'speak to', 'talk to', 'complaint', 'angry', 'vilikku', 'വിളിക്ക')) {
    callback('customer asked for a person')
    return reply('Sure. I will ask the owner to call you back.', 'ശരി. ഉടമയോട് തിരികെ വിളിക്കാൻ പറയാം.', 'human', { handover: true })
  }
  if (has('cost', 'price', 'rate', 'how much', 'ethra', 'വില', 'എത്ര')) {
    callback('asked for a price')
    return reply(
      'I do not have a fixed price for that. I will ask the owner to call you back with the exact amount.',
      'അതിന് ഒരു നിശ്ചിത വില എന്റെ കയ്യിലില്ല. കൃത്യമായ തുക പറയാൻ ഉടമയോട് വിളിക്കാൻ പറയാം.',
      'price',
      { handover: true },
    )
  }
  if (has('where', 'location', 'address', 'evide', 'timing', 'open', 'സ്ഥലം')) {
    tools.push({ name: 'get_garage_info', args: '', result: `${business.address}; ${formatPhone(business.phone)}` })
    return reply(
      `We are at ${business.address}. For the timings, call ${formatPhone(business.phone)}.`,
      `ഞങ്ങൾ ${business.address}-ൽ ആണ്. സമയത്തിന് ${formatPhone(business.phone)} വിളിക്കൂ.`,
      'location',
    )
  }
  if (offered && has('yes', 'ok', 'okay', 'sure', 'confirm', 'mathi', 'sheri', 'athe', 'ശരി', 'മതി', 'ബുക്ക്')) {
    tools.push({ name: 'book_appointment', args: `slot: ${offered}`, result: 'booked (test only, nothing saved)' })
    return reply(
      `Done. ${vehicle ? vehicleLabel(vehicle) : 'Your vehicle'} is booked for ${offered}. You will get a WhatsApp confirmation.`,
      `ശരി. ${offered}-ന് ബുക്ക് ചെയ്തു. WhatsApp-ൽ സ്ഥിരീകരണം ലഭിക്കും.`,
      'confirm_booking',
    )
  }
  if (has('book', 'slot', 'free', 'tomorrow', 'naale', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'വരാം', 'ബുക്ക്')) {
    const dayIso = addDaysISO(today, 1 + (hash(`${customer?.id ?? 0}:${today}`) % 3))
    const time = SLOT_TIMES[hash(`${customer?.id ?? 1}`) % SLOT_TIMES.length] ?? '10 AM'
    const slot = `${dayLabel(dayIso)}, ${time}`
    tools.push({ name: 'check_slots', args: `date: ${dayIso}`, result: `free: ${SLOT_TIMES.join(', ')}` })
    return reply(`${slot} is free. Shall I book it?`, `${slot} ഒഴിവുണ്ട്. ബുക്ക് ചെയ്യട്ടെ?`, 'slots', { offered_slot: slot })
  }
  if (has('service', 'due', 'when', 'eppol', 'ennaanu', 'സർവീസ്', 'എപ്പോൾ')) {
    if (!customer || !vehicle) {
      return reply(
        'I could not find your record. May I have your name or phone number?',
        'നിങ്ങളുടെ വിവരം കണ്ടില്ല. പേരോ ഫോൺ നമ്പറോ പറയാമോ?',
        'ask_identity',
      )
    }
    tools.push({ name: 'get_customer', args: customer.name, result: `${vehicleLabel(vehicle)}, next service ${due ?? 'not set'}` })
    return reply(
      `Your ${vehicleLabel(vehicle)} service is due ${due ? `on ${dayLabel(due)}` : 'soon'}. Shall I book a slot for you?`,
      `നിങ്ങളുടെ ${vehicleLabel(vehicle)} സർവീസ് ${due ? `${dayLabel(due)}-ന്` : 'ഉടൻ'} ആണ്. ഒരു സ്ലോട്ട് ബുക്ക് ചെയ്യട്ടെ?`,
      'due_date',
    )
  }
  // Not understood: ask once more, then hand over to a person.
  if (misses + 1 >= 2) {
    callback('could not understand twice')
    return reply(
      'I am sorry, I could not follow. I will ask the owner to call you back.',
      'ക്ഷമിക്കണം, മനസ്സിലായില്ല. ഉടമയോട് തിരികെ വിളിക്കാൻ പറയാം.',
      'unknown',
      { handover: true, misses: misses + 1 },
    )
  }
  return reply(
    'Sorry, I did not catch that. Do you want to book a service, or shall I ask the owner to call you?',
    'ക്ഷമിക്കണം, മനസ്സിലായില്ല. സർവീസ് ബുക്ക് ചെയ്യണോ, അതോ ഉടമയോട് വിളിക്കാൻ പറയണോ?',
    'unknown',
    { misses: misses + 1 },
  )
}

export const customerRefOf = (c: DbCustomer): CustomerRef => customerRef(c)

/* --------------------------------------------------------------------- seed */

/** Demo history: about 28 calls over the last 3 weeks, a few waiting booking requests. */
export function seedVoice(db: Db, biz: DbBusiness, now: Date) {
  const nowMs = now.getTime()
  biz.voice = defaultVoiceConfig(db.users.find((u) => u.business_id === biz.id && u.role === 'owner')?.full_name)
  const founded = new Date(nowMs - 30 * DAY_MS).toISOString()
  for (const s of DEFAULT_SCRIPTS) {
    db.seq += 1
    db.voice_scripts.push({ id: db.seq, business_id: biz.id, ...s, created_at: founded })
  }
  const owner = db.users.find((u) => u.business_id === biz.id && u.role === 'owner')
  if (!owner) return
  const customers = db.customers.filter((c) => c.business_id === biz.id && !c.do_not_contact).slice(10, 40)
  const script = DEFAULT_SCRIPTS[0]!
  customers.forEach((customer, index) => {
    const vehicle = db.vehicles.find((v) => v.customer_id === customer.id)
    if (!vehicle) return
    const schedule = db.schedules.find((s) => s.vehicle_id === vehicle.id)
    const cycle = schedule ? db.cycles.find((c) => c.schedule_id === schedule.id && c.status === 'open') : undefined
    const ageDays = index < 4 ? 0 : 1 + ((index * 5) % 20)
    const startAt = nowMs - ageDays * DAY_MS - (index < 4 ? (2 + index) * 3_600_000 : (index % 7) * 3_600_000)
    db.seq += 1
    const id = db.seq
    const sim = index < 3 ? { result: 'answered' as const, ring_s: 9, talk_s: 24, key: '1' as const } : simulateCall(customer.phone, id)
    const row: DbVoiceCall = {
      id,
      business_id: biz.id,
      campaign_id: 0,
      customer_id: customer.id,
      vehicle_id: vehicle.id,
      cycle_id: cycle?.id ?? null,
      phone: customer.phone,
      script_key: script.key,
      script_name: script.name,
      language: index % 4 === 1 ? 'ml' : 'en',
      user_id: owner.id,
      created_at: new Date(startAt).toISOString(),
      scheduled_for: null,
      attempt: 1,
      ...sim,
      rate_min: biz.voice.rate_per_minute,
      rate_unanswered: biz.voice.rate_unanswered,
      fallback_message_id: null,
    }
    // Unanswered calls got the WhatsApp fallback, so the two logs agree.
    if (row.result !== 'answered') {
      db.seq += 1
      const phoneSim = simulateWhatsApp(customer.phone, db.seq, 'followup')
      const wa: DbWaMessage = {
        id: db.seq,
        business_id: biz.id,
        customer_id: customer.id,
        phone: customer.phone,
        vehicle_id: vehicle.id,
        cycle_id: cycle?.id ?? null,
        kind: 'followup',
        template_key: 'tried_to_call',
        template_name: 'We tried to call you',
        language: row.language,
        category: 'utility',
        mode: 'api',
        text: renderTemplate(
          row.language === 'ml'
            ? 'നമസ്കാരം {customer}, {vehicle} ({reg_no}) സർവീസ് {due_date}-ന് ആയതിനാൽ {garage}-ൽ നിന്ന് വിളിച്ചിരുന്നു. വിളിക്കാൻ സൗകര്യമുള്ള സമയം അറിയിക്കൂ. {garage_phone}'
            : 'Hello {customer}, we tried to call you from {garage} about your {vehicle} ({reg_no}) service due on {due_date}. Reply with a good time to call. {garage_phone}',
          { customerName: customer.name, vehicle, dueDate: cycle?.due_date ?? null, garageName: biz.name, garagePhone: formatPhone(biz.phone) },
        ),
        user_id: owner.id,
        created_at: new Date(startAt + (row.ring_s + 25) * 1000).toISOString(),
        scheduled_for: null,
        cost: biz.whatsapp.rate_utility,
        ...phoneSim,
        reply_read: true,
      }
      db.wa_messages.push(wa)
      row.fallback_message_id = wa.id
    }
    db.voice_calls.push(row)
  })
}
