/** Demo WhatsApp data: templates, settings and a month of message history for the demo garage. */
import { formatPhone } from '@/lib/format'
import { renderTemplate } from '@/lib/whatsapp'
import type { MessageLanguage, WaKind, WaReplyTag } from '@/lib/api/types'
import type { Db, DbBusiness, DbWaMessage, DbWaTemplate } from './schema'
import { DEFAULT_TEMPLATES, defaultWaConfig, defaultWaEvents } from './wa-defaults'
import { simulate, templateText } from './whatsapp'

const HOUR = 3_600_000
const DAY = 24 * HOUR

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function seedWhatsApp(db: Db, biz: DbBusiness, now: Date) {
  const nowMs = now.getTime()
  const rand = mulberry32(777)
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))

  biz.whatsapp = defaultWaConfig(biz.phone)
  biz.wa_events = defaultWaEvents()

  const founded = new Date(nowMs - 40 * DAY).toISOString()
  const templates: DbWaTemplate[] = DEFAULT_TEMPLATES.map((t) => ({
    ...t,
    id: ++db.seq,
    business_id: biz.id,
    created_at: founded,
    submitted_at: founded,
  }))
  db.wa_templates.push(...templates)
  const byKey = (key: string) => templates.find((t) => t.key === key)!

  const owner = db.users.find((u) => u.business_id === biz.id && u.role === 'owner')
  const staff = db.users.find((u) => u.business_id === biz.id && u.role === 'staff') ?? owner
  if (!owner || !staff) return

  const customers = db.customers.filter((c) => c.business_id === biz.id && !c.do_not_contact).slice(0, 36)

  // Four fresh conversations (replied within the last day) so the inbox and a few
  // open 24-hour windows are visible on first load.
  const fresh: { text: string; tag: WaReplyTag; hoursAgo: number }[] = [
    { text: 'Yes, please book. Saturday morning is fine.', tag: 'book', hoursAgo: 3 },
    { text: 'Please call me after 5 PM.', tag: 'call_me', hoursAgo: 5 },
    { text: 'How much will the service cost?', tag: 'question', hoursAgo: 8 },
    { text: 'Ok, tomorrow 10 AM.', tag: 'book', hoursAgo: 11 },
  ]

  customers.forEach((customer, index) => {
    const vehicle = db.vehicles.find((v) => v.customer_id === customer.id)
    if (!vehicle) return
    const schedule = db.schedules.find((s) => s.vehicle_id === vehicle.id)
    const cycle = schedule
      ? db.cycles.find((c) => c.schedule_id === schedule.id && (c.status === 'open' || c.status === 'booked'))
      : undefined
    const dueDate = cycle?.due_date ?? schedule?.next_due_date ?? null

    const isFresh = index < fresh.length
    const ageDays = isFresh ? 0 : int(1, 28)
    const createdMs = isFresh
      ? nowMs - (fresh[index]!.hoursAgo + 0.3) * HOUR
      : nowMs - ageDays * DAY - int(0, 7) * HOUR
    const mode = ageDays > 14 ? 'tap' : 'api'
    const kind: WaKind = isFresh ? 'due_reminder' : index % 9 === 0 ? 'thank_you' : index % 7 === 3 ? 'poster' : 'due_reminder'
    const template = kind === 'thank_you' ? byKey('thank_you') : kind === 'poster' ? byKey(index % 2 ? 'poster_brakes' : 'poster_monsoon') : byKey('due_reminder')
    const language: MessageLanguage = index % 5 === 2 ? 'ml' : 'en'
    const text = renderTemplate(templateText(biz, template, language), {
      customerName: customer.name,
      vehicle,
      dueDate,
      garageName: biz.name,
      garagePhone: formatPhone(biz.phone),
    })
    const id = ++db.seq
    const sim =
      mode === 'tap'
        ? { fails: false, failure_reason: '', delivered_after_s: 0, read_after_s: null, reply_after_s: null, reply_text: '', reply_tag: null }
        : isFresh
          ? {
              fails: false,
              failure_reason: '',
              delivered_after_s: 4,
              read_after_s: 40,
              reply_after_s: 300 + index * 60,
              reply_text: fresh[index]!.text,
              reply_tag: fresh[index]!.tag,
            }
          : simulate(customer.phone, id, kind)

    const row: DbWaMessage = {
      id,
      business_id: biz.id,
      customer_id: customer.id,
      phone: customer.phone,
      vehicle_id: vehicle.id,
      cycle_id: cycle?.id ?? null,
      kind,
      template_key: template.key,
      template_name: template.name,
      language,
      category: template.category,
      mode,
      text,
      user_id: index % 3 === 0 ? owner.id : staff.id,
      created_at: new Date(createdMs).toISOString(),
      scheduled_for: null,
      cost: mode === 'api' ? (template.category === 'marketing' ? biz.whatsapp.rate_marketing : biz.whatsapp.rate_utility) : 0,
      ...sim,
      // Older replies were already read; only the fresh ones are waiting in the inbox.
      reply_read: !isFresh,
    }
    db.wa_messages.push(row)
  })
}
