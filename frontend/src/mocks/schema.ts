/**
 * Storage model of the demo backend. It mirrors the PDF data model
 * (Business, Membership, Customer, ServiceItem+VehicleDetail, ServiceSchedule,
 * ServiceCycle, FollowUp, JobCard). Every row carries `business_id`; every
 * handler filters by the logged-in user's business, as Django must.
 */
import type {
  Channel,
  CycleStatus,
  FollowUpResult,
  GarageType,
  ImportRow,
  JobStatus,
  MessageLanguage,
  Role,
  ServiceType,
  WaCategory,
  WaConfig,
  WaEventKey,
  WaKind,
  WaMode,
  WaReplyTag,
  WaTemplateStatus,
  VoiceConfig,
} from '@/lib/api/types'

export const DB_VERSION = 5

export interface DbBusiness {
  id: number
  name: string
  type: GarageType
  phone: string
  address: string
  settings: {
    default_interval_months: number
    today_window_days: number
    message_language: MessageLanguage
    message_template_en: string
    message_template_ml: string
  }
  whatsapp: WaConfig
  wa_events: Record<WaEventKey, { enabled: boolean; days: number; template_key: string | null }>
  voice: VoiceConfig
}

export interface DbUser {
  id: number
  business_id: number
  username: string
  password: string
  full_name: string
  phone: string
  role: Role
  is_active: boolean
  last_login: string | null
}

export interface DbCustomer {
  id: number
  business_id: number
  name: string
  phone: string
  do_not_contact: boolean
  contact_permission_note: string
  created_at: string
}

/** ServiceItem + VehicleDetail, merged for the demo. */
export interface DbVehicle {
  id: number
  business_id: number
  customer_id: number
  registration_number: string
  make: string
  model: string
  created_at: string
}

export interface DbSchedule {
  id: number
  business_id: number
  vehicle_id: number
  interval_months: number
  last_service_date: string | null
  next_due_date: string | null
  last_km: number | null
}

export interface DbCycle {
  id: number
  business_id: number
  schedule_id: number
  due_date: string
  next_action_date: string | null
  status: CycleStatus
  booked_date: string | null
  closed_reason: string
  closed_at: string | null
  created_at: string
}

export interface DbFollowUp {
  id: number
  business_id: number
  cycle_id: number
  user_id: number
  channel: Channel
  result: FollowUpResult
  note: string
  contacted_at: string
  next_date: string | null
  booked_date: string | null
  closed_reason: string
}

export interface DbJobCard {
  id: number
  business_id: number
  number: string
  vehicle_id: number
  cycle_id: number | null
  service_type: ServiceType
  status: JobStatus
  date: string
  completed_at: string | null
  km: number | null
  complaint: string
  work_done: string
  parts_notes: string
  amount: string | null
  created_by: number
  created_at: string
}

export interface DbImport {
  id: string
  business_id: number
  file_name: string
  rows: ImportRow[]
  committed: boolean
}

/**
 * One WhatsApp message to a customer (or a bare number). `mode: 'tap'` rows only record that
 * staff opened WhatsApp. For `mode: 'api'` the delivery timeline is decided at send time and
 * revealed as real time passes, so the demo can show sent → delivered → read → reply.
 */
export interface DbWaMessage {
  id: number
  business_id: number
  customer_id: number | null
  phone: string
  vehicle_id: number | null
  cycle_id: number | null
  kind: WaKind
  template_key: string | null
  template_name: string
  language: MessageLanguage
  category: WaCategory
  mode: WaMode
  text: string
  user_id: number
  created_at: string
  scheduled_for: string | null
  cost: number
  fails: boolean
  failure_reason: string
  delivered_after_s: number
  read_after_s: number | null
  reply_after_s: number | null
  reply_text: string
  reply_tag: WaReplyTag | null
  reply_read: boolean
}

export interface DbWaTemplate {
  id: number
  business_id: number
  key: string
  name: string
  kind: WaKind
  category: WaCategory
  requested_category: WaCategory
  reclassified: boolean
  status: WaTemplateStatus
  rejection_reason: string
  text_en: string
  text_ml: string
  has_image: boolean
  image_title: string
  system: boolean
  created_at: string
  submitted_at: string
}

export interface DbVoiceScript {
  id: number
  business_id: number
  key: string
  name: string
  text_en: string
  text_ml: string
  system: boolean
  created_at: string
}

/** One call attempt. The outcome is decided when the call is created and revealed as time passes. */
export interface DbVoiceCall {
  id: number
  business_id: number
  campaign_id: number
  customer_id: number | null
  vehicle_id: number | null
  cycle_id: number | null
  phone: string
  script_key: string
  script_name: string
  language: MessageLanguage
  user_id: number
  created_at: string
  scheduled_for: string | null
  attempt: number
  result: 'answered' | 'no_answer' | 'busy' | 'failed'
  ring_s: number
  talk_s: number
  key: '1' | '9' | null
  rate_min: number
  rate_unanswered: number
  fallback_message_id: number | null
}

export interface Db {
  version: number
  seeded_on: string
  session_user_id: number | null
  seq: number
  businesses: DbBusiness[]
  users: DbUser[]
  customers: DbCustomer[]
  vehicles: DbVehicle[]
  schedules: DbSchedule[]
  cycles: DbCycle[]
  followups: DbFollowUp[]
  job_cards: DbJobCard[]
  imports: DbImport[]
  wa_messages: DbWaMessage[]
  wa_templates: DbWaTemplate[]
  voice_scripts: DbVoiceScript[]
  voice_calls: DbVoiceCall[]
}

/** Cycles that still need attention or are in the workshop. One per schedule. */
export const ACTIVE_CYCLE_STATUSES: readonly CycleStatus[] = ['open', 'booked', 'in_service']
