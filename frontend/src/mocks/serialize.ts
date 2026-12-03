/** Turns storage rows into the exact JSON shapes a DRF serializer would return. */
import type {
  CustomerDetail,
  CustomerListItem,
  CustomerRef,
  FollowUp,
  JobCard,
  Me,
  ServiceCycle,
  ServiceSchedule,
  Vehicle,
  VehicleRef,
} from '@/lib/api/types'
import { activeCycle, cycleFollowups, scheduleOfVehicle } from './db'
import type { Db, DbCustomer, DbCycle, DbFollowUp, DbJobCard, DbSchedule, DbUser, DbVehicle } from './schema'

export function meOf(db: Db, user: DbUser): Me {
  const b = db.businesses.find((x) => x.id === user.business_id)
  if (!b) throw new Error('User without business')
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    business: { id: b.id, name: b.name, type: b.type, phone: b.phone, address: b.address },
  }
}

export function customerRef(c: DbCustomer): CustomerRef {
  return { id: c.id, name: c.name, phone: c.phone, do_not_contact: c.do_not_contact }
}

export function vehicleRef(v: DbVehicle): VehicleRef {
  return { id: v.id, registration_number: v.registration_number, make: v.make, model: v.model }
}

export function scheduleOut(s: DbSchedule): ServiceSchedule {
  return {
    id: s.id,
    interval_months: s.interval_months,
    last_service_date: s.last_service_date,
    next_due_date: s.next_due_date,
    last_km: s.last_km,
  }
}

export function followUpOut(db: Db, f: DbFollowUp): FollowUp {
  const user = db.users.find((u) => u.id === f.user_id)
  return {
    id: f.id,
    cycle: f.cycle_id,
    user: f.user_id,
    user_name: user?.full_name ?? 'Unknown',
    channel: f.channel,
    result: f.result,
    note: f.note,
    contacted_at: f.contacted_at,
    next_date: f.next_date,
    booked_date: f.booked_date,
    closed_reason: f.closed_reason,
  }
}

export function cycleOut(db: Db, c: DbCycle): ServiceCycle {
  const followups = cycleFollowups(db, c.id)
  const last = followups[followups.length - 1]
  const job = db.job_cards
    .filter((j) => j.cycle_id === c.id && j.status !== 'cancelled')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  return {
    id: c.id,
    due_date: c.due_date,
    next_action_date: c.next_action_date,
    status: c.status,
    booked_date: c.booked_date,
    closed_reason: c.closed_reason,
    closed_at: c.closed_at,
    attempts: followups.length,
    last_followup: last ? followUpOut(db, last) : null,
    job_card: job ? { id: job.id, number: job.number, status: job.status } : null,
  }
}

/** Current cycle = the active one, else the most recently closed one. */
function currentCycle(db: Db, s: DbSchedule): DbCycle | undefined {
  return (
    activeCycle(db, s.id) ??
    db.cycles
      .filter((c) => c.schedule_id === s.id)
      .sort((a, b) => (b.closed_at ?? b.created_at).localeCompare(a.closed_at ?? a.created_at))[0]
  )
}

export function vehicleOut(db: Db, v: DbVehicle): Vehicle {
  const s = scheduleOfVehicle(db, v.id)
  if (!s) throw new Error(`Vehicle ${v.id} without schedule`)
  const cycle = currentCycle(db, s)
  return {
    ...vehicleRef(v),
    customer: v.customer_id,
    schedule: scheduleOut(s),
    current_cycle: cycle ? cycleOut(db, cycle) : null,
  }
}

export function customerListOut(db: Db, c: DbCustomer): CustomerListItem {
  const vehicles = db.vehicles.filter((v) => v.customer_id === c.id)
  const dues = vehicles
    .map((v) => {
      const s = scheduleOfVehicle(db, v.id)
      return s ? (activeCycle(db, s.id)?.due_date ?? null) : null
    })
    .filter((d): d is string => !!d)
    .sort()
  return {
    ...customerRef(c),
    vehicles: vehicles.map(vehicleRef),
    next_due_date: dues[0] ?? null,
    created_at: c.created_at,
  }
}

export function customerDetailOut(db: Db, c: DbCustomer): CustomerDetail {
  return {
    ...customerRef(c),
    contact_permission_note: c.contact_permission_note,
    created_at: c.created_at,
    vehicles: db.vehicles.filter((v) => v.customer_id === c.id).map((v) => vehicleOut(db, v)),
  }
}

export function jobCardOut(db: Db, j: DbJobCard): JobCard {
  const v = db.vehicles.find((x) => x.id === j.vehicle_id)
  const c = v ? db.customers.find((x) => x.id === v.customer_id) : undefined
  const s = v ? scheduleOfVehicle(db, v.id) : undefined
  if (!v || !c) throw new Error(`Job card ${j.id} without vehicle`)
  const by = db.users.find((u) => u.id === j.created_by)
  return {
    id: j.id,
    number: j.number,
    vehicle: vehicleRef(v),
    customer: customerRef(c),
    cycle: j.cycle_id,
    service_type: j.service_type,
    status: j.status,
    date: j.date,
    completed_at: j.completed_at,
    km: j.km,
    complaint: j.complaint,
    work_done: j.work_done,
    parts_notes: j.parts_notes,
    amount: j.amount,
    interval_months: s?.interval_months ?? 6,
    created_by_name: by?.full_name ?? 'Unknown',
    created_at: j.created_at,
  }
}
