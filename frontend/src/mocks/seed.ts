/**
 * Deterministic demo data, generated relative to "today" so the Today screen,
 * job board and reports always look alive. Names and numbers are fictional.
 */
import type { Channel, CycleStatus, FollowUpResult, JobStatus, ServiceType } from '@/lib/api/types'
import { addDaysISO, addMonthsISO, parseISODate } from '@/lib/dates'
import { CAR_MODELS } from '@/lib/vehicle'
import { DEFAULT_TEMPLATE_EN, DEFAULT_TEMPLATE_ML } from '@/lib/whatsapp'
import {
  DB_VERSION,
  type Db,
  type DbBusiness,
  type DbCustomer,
  type DbCycle,
  type DbFollowUp,
  type DbJobCard,
  type DbSchedule,
  type DbUser,
  type DbVehicle,
} from './schema'
import { defaultVoiceConfig, seedVoice } from './voice'
import { defaultWaConfig, defaultWaEvents } from './wa-defaults'
import { seedWhatsApp } from './wa-seed'

export const DEMO_PASSWORD = 'demo123'

const CUSTOMER_NAMES = [
  'Anil Kumar', 'Sreeja Nair', 'Mohammed Rafi', 'Thomas Joseph', 'Divya Menon', 'Arjun Pillai',
  'Fathima Rahman', 'Joseph Varghese', 'Lakshmi Warrier', 'Biju Mathew', 'Reshma Kurian', 'Vishnu Prasad',
  'Ayesha Basheer', 'George Abraham', 'Neethu Jose', 'Sajeev Panicker', 'Meera Krishnan', 'Shameer Ali',
  'Aswathy Ramesh', 'Midhun Chacko', 'Priya Sebastian', 'Rajesh Kumar', 'Gopika Suresh', 'Jacob Mathews',
  'Sneha Thomas', 'Faisal Rahman', 'Anitha George', 'Akhil Raj', 'Mariya Francis', 'Harikrishnan V',
  'Liya Paul', 'Sreejith Menon', 'Ann Mary Joseph', 'Riyas Mohammed', 'Deepa Unnikrishnan', 'Nikhil Varma',
  'Jincy Philip', 'Manoj Kumar', 'Haritha Das', 'Sebastian Kurian', 'Nisha Abdulla', 'Vinod Nambiar',
  'Remya Rajan', 'Pradeep Nair', 'Jasmine Antony', 'Kiran Babu', 'Safiya Hameed', 'Santhosh Kumar',
  'Athira Mohan', 'Rohit Menon',
]

const DISTRICTS = ['07', '07', '07', '39', '40', '41', '42', '43', '63', '17', '05', '08']
const SERIES_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

const MAKE_WEIGHTS: [string, number][] = [
  ['Maruti Suzuki', 30], ['Hyundai', 18], ['Toyota', 10], ['Tata', 10], ['Honda', 9], ['Mahindra', 7],
  ['Kia', 6], ['Renault', 3], ['Volkswagen', 3], ['Skoda', 2], ['MG', 2],
]

const PERIODIC_COMPLAINTS = [
  'General service',
  'Periodic service + oil change',
  'Service, check brake noise',
  'Service + wheel alignment',
  'Service, AC not cooling well',
  '10,000 km service',
]
const PERIODIC_WORK = [
  'Engine oil & filter changed, air filter cleaned, brakes checked, fluids topped up',
  'Full service, wheel alignment & balancing',
  'Full service, front brake pads replaced',
  'Service done, AC filter cleaned, coolant topped up',
  'Oil change, spark plugs replaced, underbody wash',
]
const PERIODIC_PARTS = [
  'Engine oil 3.5 L, oil filter, air filter',
  'Engine oil, oil filter, brake pads (front)',
  'Engine oil, oil filter, wiper blades',
  'Engine oil, oil filter, cabin filter',
  'Engine oil, oil filter, coolant 1 L',
]
const REPAIRS: [string, string, string][] = [
  ['AC not cooling', 'AC gas refilled, condenser cleaned', 'AC gas, O-rings'],
  ['Battery weak, hard start', 'Battery replaced', 'Battery 45 Ah'],
  ['Clutch feels hard', 'Clutch cable adjusted, pedal greased', ''],
  ['Headlight not working', 'Headlight bulb and fuse replaced', 'H4 bulb, 15A fuse'],
  ['Noise from front suspension', 'Front link rods replaced', 'Link rods (pair)'],
  ['Scratch on rear bumper', 'Dent removal and painting', 'Paint, primer'],
]
const NOTES: Record<FollowUpResult, string[]> = {
  no_answer: ['', 'Ringing, no answer', 'Switched off', 'Busy tone', ''],
  call_later: [
    'Driving, call in the evening',
    'Out of station till the weekend',
    'Asked to call after salary day',
    'Will check with family and confirm',
  ],
  booked: ['Coming at 10 AM', 'Will drop the car at 9:30', 'Coming after office, around 5 PM', 'Pick-up requested', ''],
  not_due_yet: ['Only 3,000 km since last service', 'Car was unused for two months'],
  went_elsewhere: ['', 'Got it done near office', 'Prefers the showroom while under warranty'],
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Scenario =
  | 'serviced'
  | 'elsewhere'
  | 'overdue'
  | 'missed'
  | 'callback'
  | 'upcoming'
  | 'arriving'
  | 'bookedFuture'
  | 'waiting'
  | 'notDue'
  | 'inService'
  | 'future'
  | 'dnc'

const PLAN: [Scenario, number][] = [
  ['serviced', 12], ['elsewhere', 3], ['overdue', 6], ['missed', 2], ['callback', 5], ['upcoming', 8],
  ['arriving', 2], ['bookedFuture', 2], ['waiting', 2], ['notDue', 1], ['inService', 3], ['future', 10], ['dnc', 2],
]

export function createSeedDb(today: string, now: Date): Db {
  const rand = mulberry32(20261128)
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T
  const D = (offset: number) => addDaysISO(today, offset)
  const minDate = (a: string, b: string) => (a < b ? a : b)
  const round50 = (n: number) => Math.round(n / 50) * 50

  const db: Db = {
    version: DB_VERSION,
    seeded_on: today,
    session_user_id: null,
    seq: 0,
    businesses: [],
    users: [],
    customers: [],
    vehicles: [],
    schedules: [],
    cycles: [],
    followups: [],
    job_cards: [],
    imports: [],
    wa_messages: [],
    wa_templates: [],
    voice_scripts: [],
    voice_calls: [],
  }
  const id = () => ++db.seq

  /* ------------------------------------------------------------ time stamps */
  const at = (date: string, hour: number, minute: number) => {
    const d = parseISODate(date)
    d.setHours(hour, minute, 0, 0)
    return d.toISOString()
  }
  let todayCursor = now.getTime() - 25 * 60_000
  const contactTime = (date: string) => {
    if (date !== today) return at(date, int(9, 18), pick([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]))
    const t = new Date(todayCursor)
    todayCursor -= int(20, 50) * 60_000
    return t.toISOString()
  }

  /* --------------------------------------------------------------- business */
  const makeBusiness = (name: string, address: string): DbBusiness => ({
    id: id(),
    name,
    type: 'car',
    phone: '9847012300',
    address,
    settings: {
      default_interval_months: 6,
      today_window_days: 7,
      message_language: 'en',
      message_template_en: DEFAULT_TEMPLATE_EN,
      message_template_ml: DEFAULT_TEMPLATE_ML,
    },
    whatsapp: defaultWaConfig('9847012300'),
    wa_events: defaultWaEvents(),
    voice: defaultVoiceConfig(),
  })
  const biz = makeBusiness('Demo Auto Works', 'NH 66 Bypass, Palarivattom, Kochi')
  db.businesses.push(biz)

  const makeUser = (businessId: number, username: string, fullName: string, role: DbUser['role'], phone: string) => {
    const user: DbUser = {
      id: id(),
      business_id: businessId,
      username,
      password: DEMO_PASSWORD,
      full_name: fullName,
      phone,
      role,
      is_active: true,
      last_login: at(D(-1), 9, 12),
    }
    db.users.push(user)
    return user
  }
  const owner = makeUser(biz.id, 'owner', 'Suresh Menon', 'owner', '9847011101')
  const anjali = makeUser(biz.id, 'staff', 'Anjali Nair', 'staff', '9847011102')
  const rahul = makeUser(biz.id, 'rahul', 'Rahul Das', 'staff', '9847011103')
  const caller = () => {
    const r = rand()
    return r < 0.6 ? anjali : r < 0.85 ? owner : rahul
  }

  /* ---------------------------------------------------- unique identifiers */
  const usedPhones = new Set<string>()
  const phone = () => {
    for (;;) {
      const p = pick(['9', '9', '9', '8', '8', '7', '6']) + String(int(100000000, 999999999))
      if (!usedPhones.has(p)) {
        usedPhones.add(p)
        return p
      }
    }
  }
  const usedRegs = new Set<string>()
  const registration = () => {
    for (;;) {
      const series = pick([...SERIES_LETTERS]) + pick([...SERIES_LETTERS])
      const reg = `KL${pick(DISTRICTS)}${series}${String(int(1000, 9999))}`
      if (!usedRegs.has(reg)) {
        usedRegs.add(reg)
        return reg
      }
    }
  }
  const randomMake = () => {
    const total = MAKE_WEIGHTS.reduce((s, [, w]) => s + w, 0)
    let r = rand() * total
    for (const [make, w] of MAKE_WEIGHTS) {
      r -= w
      if (r <= 0) return make
    }
    return 'Maruti Suzuki'
  }

  /* ------------------------------------------------------------- builders */
  const addCustomer = (businessId: number, name: string): DbCustomer => {
    const c: DbCustomer = {
      id: id(),
      business_id: businessId,
      name,
      phone: phone(),
      do_not_contact: false,
      contact_permission_note: pick([
        'Agreed to service reminders at the counter',
        'Gave number on job card; OK with WhatsApp reminders',
        'Agreed on phone to reminder calls',
      ]),
      created_at: at(D(-int(380, 720)), 11, int(0, 59)),
    }
    db.customers.push(c)
    return c
  }

  const addVehicle = (customer: DbCustomer, interval: number) => {
    const make = randomMake()
    const v: DbVehicle = {
      id: id(),
      business_id: customer.business_id,
      customer_id: customer.id,
      registration_number: registration(),
      make,
      model: pick(CAR_MODELS[make] ?? ['Swift']),
      created_at: customer.created_at,
    }
    const s: DbSchedule = {
      id: id(),
      business_id: customer.business_id,
      vehicle_id: v.id,
      interval_months: interval,
      last_service_date: null,
      next_due_date: null,
      last_km: null,
    }
    db.vehicles.push(v)
    db.schedules.push(s)
    return { v, s }
  }

  const addCycle = (s: DbSchedule, due: string, status: CycleStatus = 'open'): DbCycle => {
    const c: DbCycle = {
      id: id(),
      business_id: s.business_id,
      schedule_id: s.id,
      due_date: due,
      next_action_date: status === 'open' ? due : null,
      status,
      booked_date: null,
      closed_reason: '',
      closed_at: null,
      created_at: at(addDaysISO(due, -int(170, 185)), 18, 0),
    }
    db.cycles.push(c)
    if (status !== 'closed') s.next_due_date = due
    return c
  }

  const addFollowUp = (
    c: DbCycle,
    date: string,
    result: FollowUpResult,
    extra: { next?: string; booked?: string; note?: string; reason?: string; channel?: Channel } = {},
  ): DbFollowUp => {
    const f: DbFollowUp = {
      id: id(),
      business_id: c.business_id,
      cycle_id: c.id,
      user_id: caller().id,
      channel: extra.channel ?? (rand() < 0.75 ? 'call' : 'whatsapp'),
      result,
      note: extra.note ?? pick(NOTES[result]),
      contacted_at: contactTime(date),
      next_date: extra.next ?? null,
      booked_date: extra.booked ?? null,
      closed_reason: extra.reason ?? '',
    }
    db.followups.push(f)
    return f
  }

  const addJob = (
    v: DbVehicle,
    c: DbCycle | null,
    opts: { type: ServiceType; status: JobStatus; date: string; km: number | null; amount?: number | null },
  ): DbJobCard => {
    const repair = pick(REPAIRS)
    const periodic = opts.type === 'periodic'
    const done = opts.status === 'completed'
    const j: DbJobCard = {
      id: id(),
      business_id: v.business_id,
      number: '',
      vehicle_id: v.id,
      cycle_id: c?.id ?? null,
      service_type: opts.type,
      status: opts.status,
      date: opts.date,
      completed_at: done ? at(opts.date, int(16, 18), int(0, 59)) : null,
      km: opts.km,
      complaint: periodic ? pick(PERIODIC_COMPLAINTS) : repair[0],
      work_done: done || opts.status === 'in_progress' ? (periodic ? pick(PERIODIC_WORK) : repair[1]) : '',
      parts_notes: done ? (periodic ? pick(PERIODIC_PARTS) : repair[2]) : '',
      amount:
        opts.amount === null
          ? null
          : String(opts.amount ?? round50(periodic ? int(2400, 6800) : int(600, 9500))) + '.00',
      created_by: rand() < 0.7 ? anjali.id : owner.id,
      created_at: at(opts.date, int(9, 11), int(0, 59)),
    }
    db.job_cards.push(j)
    return j
  }

  const closeServiced = (c: DbCycle, date: string) => {
    c.status = 'closed'
    c.closed_reason = 'Serviced'
    c.closed_at = at(date, 17, 45)
    c.next_action_date = null
  }

  /** Completed periodic services before (and including) `last`. */
  const history = (v: DbVehicle, s: DbSchedule, last: string, kmAtLast: number) => {
    const older = int(1, 2)
    for (let k = older; k >= 1; k--) {
      const date = addDaysISO(addMonthsISO(last, -s.interval_months * k), int(-5, 5))
      const c = addCycle(s, addDaysISO(date, int(-6, 2)), 'closed')
      addJob(v, c, { type: 'periodic', status: 'completed', date, km: Math.max(1200, kmAtLast - k * int(4500, 7000)) })
      closeServiced(c, date)
    }
    const c = addCycle(s, addDaysISO(last, int(-6, 2)), 'closed')
    addJob(v, c, { type: 'periodic', status: 'completed', date: last, km: kmAtLast })
    closeServiced(c, last)
    s.last_service_date = last
    s.last_km = kmAtLast
  }

  /* ------------------------------------------------------------ scenarios */
  const customers = CUSTOMER_NAMES.map((name) => addCustomer(biz.id, name))
  const scenarios: Scenario[] = PLAN.flatMap(([s, n]) => Array.from({ length: n }, () => s))
  // Deterministic shuffle so scenarios spread across names.
  for (let i = scenarios.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[scenarios[i], scenarios[j]] = [scenarios[j] as Scenario, scenarios[i] as Scenario]
  }
  const secondVehicleOwners = [1, 4, 7, 10, 15, 22, 30, 41]
  const counters: Partial<Record<Scenario, number>> = {}
  const futureVehicles: { v: DbVehicle; s: DbSchedule }[] = []
  const upcomingVehicles: DbVehicle[] = []
  const overdueDays = [1, 3, 6, 12, 21, 34]
  const upcomingDays = [0, 0, 1, 2, 3, 5, 6, 7]

  scenarios.forEach((scenario, index) => {
    const customer =
      index < customers.length
        ? (customers[index] as DbCustomer)
        : (customers[secondVehicleOwners[index - customers.length] ?? 0] as DbCustomer)
    const k = counters[scenario] ?? 0
    counters[scenario] = k + 1

    const interval = scenario === 'future' && rand() < 0.3 ? 12 : rand() < 0.1 ? 4 : 6
    const { v, s } = addVehicle(customer, interval)
    const km = int(14, 96) * 1000 + int(0, 9) * 100
    const lastFor = (due: string) => addMonthsISO(due, -interval)

    switch (scenario) {
      case 'serviced': {
        const due0 = D(-int(4, 58))
        history(v, s, lastFor(due0), km - int(4500, 7000))
        const c = addCycle(s, due0)
        let day = minDate(addDaysISO(due0, int(-3, 2)), D(-6))
        const pattern = pick(['booked', 'no_answer', 'call_later', 'booked'] as const)
        if (pattern !== 'booked') {
          addFollowUp(c, day, pattern, { next: addDaysISO(day, 1) })
          day = addDaysISO(day, int(1, 2))
        }
        const booked = minDate(addDaysISO(day, int(1, 3)), D(-1))
        addFollowUp(c, day, 'booked', { booked })
        addJob(v, c, { type: 'periodic', status: 'completed', date: booked, km })
        closeServiced(c, booked)
        s.last_service_date = booked
        s.last_km = km
        addCycle(s, addMonthsISO(booked, interval))
        break
      }
      case 'elsewhere': {
        const due0 = D(-int(8, 40))
        history(v, s, lastFor(due0), km)
        const c = addCycle(s, due0)
        const d1 = minDate(addDaysISO(due0, int(0, 3)), D(-4))
        addFollowUp(c, d1, 'no_answer', { next: addDaysISO(d1, 2) })
        const d2 = k === 0 ? today : addDaysISO(d1, 2)
        const reason = pick(['Another garage', 'Authorised service centre', 'Sold the vehicle'])
        addFollowUp(c, d2, 'went_elsewhere', { reason })
        c.status = 'closed'
        c.closed_reason = `Went elsewhere: ${reason}`
        c.closed_at = contactTime(d2)
        c.next_action_date = null
        break
      }
      case 'overdue': {
        const due = D(-(overdueDays[k] ?? 5))
        history(v, s, lastFor(due), km)
        addCycle(s, due)
        break
      }
      case 'missed': {
        const due = D(-int(4, 12))
        history(v, s, lastFor(due), km)
        const c = addCycle(s, due, 'booked')
        const booked = D(-(k + 1))
        addFollowUp(c, D(-int(5, 7)), 'booked', { booked })
        c.booked_date = booked
        c.next_action_date = booked
        break
      }
      case 'callback': {
        const due = D(-int(1, 14))
        history(v, s, lastFor(due), km)
        const c = addCycle(s, due)
        let next = today
        if (k === 0) addFollowUp(c, D(-1), 'no_answer', { next: today })
        if (k === 1) addFollowUp(c, D(-3), 'call_later', { next: today, note: 'Out of station, call today' })
        if (k === 2) {
          addFollowUp(c, D(-4), 'no_answer', { next: D(-2) })
          addFollowUp(c, D(-2), 'no_answer', { next: D(-1), note: 'Switched off' })
          next = D(-1)
        }
        if (k === 3) {
          addFollowUp(c, D(-9), 'booked', { booked: D(-6) })
          addFollowUp(c, D(-5), 'call_later', { next: today, note: 'Missed the booking, asked to call again' })
        }
        if (k >= 4) {
          addFollowUp(c, D(-2), 'no_answer', { next: D(-1) })
          addFollowUp(c, D(-1), 'no_answer', { next: today })
        }
        c.next_action_date = next
        break
      }
      case 'upcoming': {
        const due = D(upcomingDays[k] ?? 4)
        history(v, s, lastFor(due), km)
        addCycle(s, due)
        upcomingVehicles.push(v)
        break
      }
      case 'arriving': {
        const due = D(int(-4, 3))
        history(v, s, lastFor(due), km)
        const c = addCycle(s, due, 'booked')
        addFollowUp(c, D(-int(2, 4)), 'booked', { booked: today, note: k === 0 ? 'Coming at 10 AM' : 'Will drop the car at 9:30' })
        c.booked_date = today
        c.next_action_date = today
        break
      }
      case 'bookedFuture': {
        const due = D(int(-3, 6))
        history(v, s, lastFor(due), km)
        const c = addCycle(s, due, 'booked')
        const booked = D(int(2, 4))
        addFollowUp(c, today, 'booked', { booked })
        c.booked_date = booked
        c.next_action_date = booked
        break
      }
      case 'waiting': {
        const due = D(int(-6, 2))
        history(v, s, lastFor(due), km)
        const c = addCycle(s, due)
        const next = k === 0 ? D(2) : D(5)
        if (k === 0) addFollowUp(c, today, 'no_answer', { next })
        else addFollowUp(c, D(-1), 'call_later', { next, note: 'Asked to call next week' })
        c.next_action_date = next
        break
      }
      case 'notDue': {
        const due = D(-3)
        history(v, s, lastFor(due), km)
        const c = addCycle(s, due)
        const moved = D(21)
        addFollowUp(c, today, 'not_due_yet', { next: moved, note: 'Only 3,000 km since last service' })
        c.due_date = moved
        c.next_action_date = moved
        s.next_due_date = moved
        break
      }
      case 'inService': {
        const due = D(int(-6, 1))
        history(v, s, lastFor(due), km)
        const c = addCycle(s, due, 'in_service')
        const booked = D(-(k % 2))
        addFollowUp(c, D(-int(2, 4)), 'booked', { booked })
        c.booked_date = booked
        c.next_action_date = null
        addJob(v, c, {
          type: 'periodic',
          status: k === 0 ? 'open' : 'in_progress',
          date: booked,
          km: km + int(4000, 6000),
          amount: k === 2 ? round50(int(3000, 5000)) : null,
        })
        break
      }
      case 'future': {
        const maxBack = Math.floor(interval * 30.4) - 15
        const last = D(-int(20, Math.max(25, Math.min(maxBack, 160))))
        history(v, s, last, km)
        addCycle(s, addMonthsISO(last, interval))
        futureVehicles.push({ v, s })
        break
      }
      case 'dnc': {
        customer.do_not_contact = true
        customer.contact_permission_note = `Asked not to be contacted (phone call, ${D(-int(30, 60))})`
        const due = D(-int(5, 20))
        history(v, s, lastFor(due), km)
        addCycle(s, due)
        break
      }
    }
  })

  /* -------------------------------------- repair-only jobs (not follow-ups) */
  futureVehicles.slice(0, 4).forEach(({ v, s }) => {
    addJob(v, null, { type: 'repair', status: 'completed', date: D(-int(2, 50)), km: (s.last_km ?? 30000) + int(500, 3000) })
  })
  const openRepair = futureVehicles[4]
  if (openRepair) addJob(openRepair.v, null, { type: 'repair', status: 'open', date: today, km: (openRepair.s.last_km ?? 0) + 1800, amount: null })
  const wipRepair = futureVehicles[5]
  if (wipRepair) addJob(wipRepair.v, null, { type: 'repair', status: 'in_progress', date: D(-1), km: (wipRepair.s.last_km ?? 0) + 2600, amount: null })
  const cancelled = upcomingVehicles[0]
  if (cancelled) {
    const j = addJob(cancelled, null, { type: 'repair', status: 'cancelled', date: D(-8), km: null, amount: null })
    j.work_done = ''
    j.parts_notes = 'Customer did not wait'
  }

  /* --------------------------------- a second garage, to prove isolation */
  const other = makeBusiness('Other Garage (isolation check)', 'Thrissur')
  db.businesses.push(other)
  makeUser(other.id, 'other', 'Other Garage Owner', 'owner', '9847011199')
  for (const name of ['Isolation Test One', 'Isolation Test Two', 'Isolation Test Three']) {
    const c = addCustomer(other.id, name)
    const { v, s } = addVehicle(c, 6)
    history(v, s, addMonthsISO(D(-10), -6), 40000)
    addCycle(s, D(-10))
  }

  /* ----------------------------------------- WhatsApp templates and history */
  seedWhatsApp(db, biz, now)
  seedVoice(db, biz, now)

  /* ------------------------------------------ chronological job numbers */
  const jobs = [...db.job_cards].sort((a, b) => (a.date + a.created_at).localeCompare(b.date + b.created_at))
  jobs.forEach((j, i) => {
    j.number = `JC-${1001 + i}`
  })

  return db
}
