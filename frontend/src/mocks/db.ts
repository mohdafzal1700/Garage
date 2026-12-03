import { diffDays, todayISO } from '@/lib/dates'
import { ACTIVE_CYCLE_STATUSES, DB_VERSION, type Db, type DbCycle, type DbFollowUp } from './schema'
import { createSeedDb } from './seed'
import { defaultVoiceConfig, seedVoice } from './voice'
import { defaultWaConfig, defaultWaEvents } from './wa-defaults'
import { seedWhatsApp } from './wa-seed'

const STORAGE_KEY = 'gf-demo-db'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const DAY_MS = 86_400_000

let cache: Db | null = null

/**
 * Keep the demo "alive": when the browser opens it on a later day, every date
 * moves forward by the same number of days, so Today never goes stale and
 * anything the user added is preserved.
 */
function shift(value: unknown, days: number): unknown {
  if (typeof value === 'string') {
    if (DATE_RE.test(value)) {
      const [y, m, d] = value.split('-').map(Number)
      const date = new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    }
    if (DATETIME_RE.test(value)) return new Date(new Date(value).getTime() + days * DAY_MS).toISOString()
    return value
  }
  if (Array.isArray(value)) return value.map((v) => shift(v, days))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shift(v, days)]))
  }
  return value
}

/**
 * A copy saved by an earlier build of the demo can be missing newer parts (the WhatsApp module
 * added `wa_messages`, `wa_templates` and per-garage WhatsApp settings). Fill them in instead of
 * failing every request, and keep the person's own data and login.
 */
function repairDb(db: Db) {
  if (!Array.isArray(db.wa_messages)) db.wa_messages = []
  if (!Array.isArray(db.wa_templates)) db.wa_templates = []
  if (!Array.isArray(db.voice_scripts)) db.voice_scripts = []
  if (!Array.isArray(db.voice_calls)) db.voice_calls = []
  for (const b of db.businesses) {
    if (!b.whatsapp) b.whatsapp = defaultWaConfig(b.phone)
    if (!b.wa_events) b.wa_events = defaultWaEvents()
    if (!b.voice) b.voice = defaultVoiceConfig()
  }
  const demo = db.businesses[0]
  if (demo && !db.wa_templates.some((t) => t.business_id === demo.id)) seedWhatsApp(db, demo, new Date())
  if (demo && !db.voice_scripts.some((s) => s.business_id === demo.id)) seedVoice(db, demo, new Date())
}

export function getDb(): Db {
  if (cache) return cache
  const today = todayISO()
  let db: Db | null = null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) db = JSON.parse(raw) as Db
  } catch {
    db = null
  }
  if (!db || db.version !== DB_VERSION) {
    db = createSeedDb(today, new Date())
  } else if (db.seeded_on !== today) {
    const session = db.session_user_id
    db = shift(db, diffDays(today, db.seeded_on)) as Db
    db.seeded_on = today
    db.session_user_id = session
  }
  repairDb(db) // after the date shift, so anything it adds is dated from today
  cache = db
  saveDb()
  return db
}

export function saveDb() {
  if (!cache) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // Storage full or blocked (private mode): the demo keeps working in memory.
  }
}

export function resetDb(): Db {
  const session = cache?.session_user_id ?? null
  cache = createSeedDb(todayISO(), new Date())
  cache.session_user_id = session
  saveDb()
  return cache
}

export function nextId(db: Db) {
  db.seq += 1
  return db.seq
}

/* ---------------------------------------------------------------- lookups */

export function cycleFollowups(db: Db, cycleId: number): DbFollowUp[] {
  return db.followups
    .filter((f) => f.cycle_id === cycleId)
    .sort((a, b) => a.contacted_at.localeCompare(b.contacted_at))
}

export function activeCycle(db: Db, scheduleId: number): DbCycle | undefined {
  return db.cycles.find((c) => c.schedule_id === scheduleId && ACTIVE_CYCLE_STATUSES.includes(c.status))
}

export function scheduleOfVehicle(db: Db, vehicleId: number) {
  return db.schedules.find((s) => s.vehicle_id === vehicleId)
}

export function cycleContext(db: Db, cycle: DbCycle) {
  const schedule = db.schedules.find((s) => s.id === cycle.schedule_id)
  const vehicle = schedule ? db.vehicles.find((v) => v.id === schedule.vehicle_id) : undefined
  const customer = vehicle ? db.customers.find((c) => c.id === vehicle.customer_id) : undefined
  if (!schedule || !vehicle || !customer) throw new Error(`Broken cycle ${cycle.id}`)
  return { schedule, vehicle, customer }
}
