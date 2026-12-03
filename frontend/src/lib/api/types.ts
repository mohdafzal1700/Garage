/**
 * API contract shared by the mock backend and the future Django REST API.
 * Field names are snake_case to match DRF serializers 1:1 (no mapping layer).
 * Dates are `YYYY-MM-DD`, datetimes ISO 8601, money is a decimal string.
 * The browser never sends a business id: Django scopes everything to the
 * logged-in user's business.
 */

export type Role = 'owner' | 'staff'
export type GarageType = 'car' | 'two_wheeler'
export type MessageLanguage = 'en' | 'ml'

export interface Business {
  id: number
  name: string
  type: GarageType
  phone: string
  address: string
}

export interface BusinessSettings {
  name: string
  type: GarageType
  phone: string
  address: string
  default_interval_months: number
  today_window_days: number
  message_language: MessageLanguage
  message_template_en: string
  message_template_ml: string
}

export interface Me {
  id: number
  username: string
  full_name: string
  role: Role
  business: Business
}

export interface Member {
  id: number
  username: string
  full_name: string
  phone: string
  role: Role
  is_active: boolean
  last_login: string | null
  followups_this_month: number
}

/* ---------------------------------------------------------------- follow-up */

export type CycleStatus = 'open' | 'booked' | 'in_service' | 'closed'
export type FollowUpResult = 'booked' | 'call_later' | 'no_answer' | 'not_due_yet' | 'went_elsewhere'
export type Channel = 'call' | 'whatsapp' | 'in_person'

export interface CustomerRef {
  id: number
  name: string
  phone: string
  do_not_contact: boolean
}

export interface VehicleRef {
  id: number
  registration_number: string
  make: string
  model: string
}

export interface FollowUp {
  id: number
  cycle: number
  user: number
  user_name: string
  channel: Channel
  result: FollowUpResult
  note: string
  contacted_at: string
  next_date: string | null
  booked_date: string | null
  closed_reason: string
}

export interface ServiceSchedule {
  id: number
  interval_months: number
  last_service_date: string | null
  next_due_date: string | null
  last_km: number | null
}

export interface ServiceCycle {
  id: number
  due_date: string
  next_action_date: string | null
  status: CycleStatus
  booked_date: string | null
  closed_reason: string
  closed_at: string | null
  attempts: number
  last_followup: FollowUp | null
  job_card: { id: number; number: string; status: JobStatus } | null
}

export interface CycleDetail extends ServiceCycle {
  followups: FollowUp[]
}

/* -------------------------------------------------------- customers/vehicles */

export interface Vehicle extends VehicleRef {
  customer: number
  schedule: ServiceSchedule
  current_cycle: ServiceCycle | null
}

export interface CustomerListItem extends CustomerRef {
  vehicles: VehicleRef[]
  next_due_date: string | null
  created_at: string
}

export interface CustomerDetail extends CustomerRef {
  contact_permission_note: string
  created_at: string
  vehicles: Vehicle[]
}

export interface CustomerHistory {
  followups: (FollowUp & { vehicle: VehicleRef })[]
  job_cards: JobCard[]
}

export type CustomerFilter = 'all' | 'due_soon' | 'overdue' | 'dnc'

export interface DuplicateCheck {
  customer: (CustomerRef & { vehicles: VehicleRef[] }) | null
  vehicle: (VehicleRef & { customer: CustomerRef }) | null
}

export interface VehicleSearchResult extends VehicleRef {
  customer: CustomerRef
  interval_months: number
  open_cycle: { id: number; status: CycleStatus; due_date: string; booked_date: string | null } | null
}

/* -------------------------------------------------------------------- today */

export type TodayBucket = 'overdue' | 'callback' | 'arriving' | 'upcoming'

export interface TodayItem {
  cycle_id: number
  bucket: TodayBucket
  due_date: string
  next_action_date: string | null
  booked_date: string | null
  status: CycleStatus
  missed_booking: boolean
  attempts: number
  last_followup: FollowUp | null
  customer: CustomerRef
  vehicle: VehicleRef
  schedule: ServiceSchedule
  /** Latest WhatsApp message to this customer, if any. */
  whatsapp?: TodayWhatsApp | null
  /** Latest automated voice call to this customer, if any. */
  voice?: TodayVoice | null
}

export interface RecentFollowUp extends FollowUp {
  customer: CustomerRef
  vehicle: VehicleRef
}

export interface TodayResponse {
  date: string
  window_days: number
  overdue: TodayItem[]
  callbacks: TodayItem[]
  arriving: TodayItem[]
  upcoming: TodayItem[]
  done_today: number
  recent: RecentFollowUp[]
}

/* ---------------------------------------------------------------- job cards */

export type JobStatus = 'open' | 'in_progress' | 'completed' | 'cancelled'
export type ServiceType = 'periodic' | 'repair'

export interface JobCard {
  id: number
  number: string
  vehicle: VehicleRef
  customer: CustomerRef
  cycle: number | null
  service_type: ServiceType
  status: JobStatus
  date: string
  completed_at: string | null
  km: number | null
  complaint: string
  work_done: string
  parts_notes: string
  amount: string | null
  interval_months: number
  created_by_name: string
  created_at: string
}

export type JobCardCounts = Record<JobStatus, number>

/* ------------------------------------------------------------------ reports */

export interface ReportTotals {
  followed_up: number
  booked: number
  came_in: number
  billed_amount: string
}

export interface ReportRecord {
  cycle_id: number
  customer: CustomerRef
  vehicle: VehicleRef
  first_contact: string
  attempts: number
  last_result: FollowUpResult
  booked_date: string | null
  came_in_date: string | null
  billed_amount: string | null
  staff: string[]
}

export interface DailyPoint {
  date: string
  total: number
  booked: number
  call_later: number
  no_answer: number
  not_due_yet: number
  went_elsewhere: number
}

export interface MonthlyReport {
  month: string
  totals: ReportTotals
  previous: ReportTotals
  due_in_month: number
  due_contacted: number
  followups_logged: number
  daily: DailyPoint[]
  results: { result: FollowUpResult; count: number }[]
  staff: { user_id: number; name: string; followups: number; booked: number }[]
  records: ReportRecord[]
}

/* ------------------------------------------------------------------- import */

export interface ImportRowData {
  name: string
  phone: string
  registration_number: string
  make: string
  model: string
  last_service_date: string
  interval_months: string
  last_km: string
}

export interface ImportRow {
  row_number: number
  data: ImportRowData
  status: 'ok' | 'error' | 'duplicate'
  errors: Partial<Record<keyof ImportRowData, string>>
  warnings: string[]
}

export interface ImportPreview {
  id: string
  file_name: string
  total: number
  ok: number
  errors: number
  duplicates: number
  rows: ImportRow[]
}

export interface ImportResult {
  created_customers: number
  created_vehicles: number
  merged: number
  skipped: number
}

/* ------------------------------------------------------------------ helpers */

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

/* ----------------------------------------------------------------- payloads */

export interface LoginPayload {
  username: string
  password: string
}

export interface NewVehiclePayload {
  registration_number: string
  make: string
  model: string
  last_service_date: string | null
  interval_months: number
  next_due_date?: string | null
  last_km?: number | null
}

export interface NewCustomerPayload {
  name: string
  phone: string
  contact_permission_note: string
  vehicles: NewVehiclePayload[]
}

export interface UpdateCustomerPayload {
  name?: string
  phone?: string
  do_not_contact?: boolean
  contact_permission_note?: string
}

export interface FollowUpPayload {
  channel: Channel
  result: FollowUpResult
  note: string
  next_date?: string | null
  booked_date?: string | null
  closed_reason?: string
}

export interface JobCardPayload {
  vehicle: number
  service_type: ServiceType
  status: 'open' | 'in_progress'
  date: string
  km: number | null
  complaint: string
  work_done: string
  parts_notes: string
  amount: string | null
  link_cycle: boolean
}

export interface JobCardUpdatePayload {
  status?: Exclude<JobStatus, 'completed'>
  service_type?: ServiceType
  km?: number | null
  complaint?: string
  work_done?: string
  parts_notes?: string
  amount?: string | null
}

export interface CompleteJobPayload {
  amount: string
  work_done: string
  next_due_date: string | null
}

export interface CompleteJobResponse {
  job_card: JobCard
  next_due_date: string | null
}

export interface SchedulePayload {
  interval_months?: number
  next_due_date?: string
}

export interface NewMemberPayload {
  full_name: string
  username: string
  phone: string
  role: Role
  password: string
}

/* ---------------------------------------------------------------- whatsapp */

export type WaMode = 'tap' | 'api'
export type WaCategory = 'utility' | 'marketing'
export type WaKind = 'due_reminder' | 'thank_you' | 'poster' | 'link' | 'message' | 'followup'
export type WaStatus = 'opened' | 'scheduled' | 'sent' | 'delivered' | 'read' | 'failed'
export type WaReplyTag = 'book' | 'call_me' | 'stop' | 'question'
export type WaTemplateStatus = 'approved' | 'pending' | 'rejected'
export type WaSegment = 'overdue' | 'due_7' | 'due_30' | 'no_visit_12m'
export type WaVendor = 'direct' | 'vendor'
export type WaPayer = 'garage' | 'platform'
export type WaQuality = 'green' | 'yellow' | 'red'
export type WaChecklistKey =
  | 'business_verified'
  | 'number_ready'
  | 'templates_approved'
  | 'payment_method'
  | 'webhook'
export type WaEventKey =
  | 'reminder_before_due'
  | 'thank_you_after_service'
  | 'missed_booking'
  | 'no_reply_call_task'
  | 'seasonal_offer'

export interface WaConfig {
  mode: WaMode
  connected: boolean
  number: string
  vendor: WaVendor
  vendor_name: string
  payer: WaPayer
  quality: WaQuality
  daily_limit: number
  /** Rupees per message, by Meta category. Confirm current rates with Meta or your provider. */
  rate_utility: number
  rate_marketing: number
  quiet_start: string
  quiet_end: string
  frequency_cap_days: number
  checklist: Record<WaChecklistKey, boolean>
}

export interface WaCounters {
  sent: number
  delivered: number
  read: number
  failed: number
  replies: number
  opened: number
}

export interface WaOverview {
  month: string
  config: WaConfig
  counters: WaCounters
  cost_month: number
  unread_replies: number
  returned: number
}

export interface WaReply {
  text: string
  tag: WaReplyTag | null
  at: string
  unread: boolean
}

export interface WaMessage {
  id: number
  customer: CustomerRef | null
  phone: string
  vehicle: VehicleRef | null
  kind: WaKind
  template_key: string | null
  template_name: string
  language: MessageLanguage
  category: WaCategory
  mode: WaMode
  status: WaStatus
  failure_reason: string
  text: string
  cost: number
  sent_at: string
  scheduled_for: string | null
  user_name: string
  reply: WaReply | null
}

export interface WaThread {
  customer: CustomerRef
  vehicle: VehicleRef | null
  last_at: string
  last_text: string
  tag: WaReplyTag | null
  unread: number
  window_open: boolean
  window_closes_at: string | null
}

export interface WaThreadEvent {
  id: string
  direction: 'out' | 'in'
  text: string
  at: string
  status?: WaStatus
  template_name?: string
  tag?: WaReplyTag | null
}

export interface WaThreadDetail extends WaThread {
  events: WaThreadEvent[]
}

export interface WaTemplate {
  id: number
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
  cost_per_message: number
  uses_30d: number
}

export interface WaTemplatePayload {
  name: string
  kind: WaKind
  category: WaCategory
  text_en: string
  text_ml: string
  has_image: boolean
  image_title: string
}

export interface WaEventRule {
  key: WaEventKey
  title: string
  description: string
  enabled: boolean
  days: number
  /** Template used; null for rules that only create a call task. */
  template_key: string | null
  /** How many customers this rule would reach right now. */
  upcoming: number
}

export interface WaBulkRecipient {
  customer: CustomerRef
  vehicle: VehicleRef | null
  cycle_id: number | null
  due_date: string | null
  text: string
}

export interface WaBulkPreview {
  segment: WaSegment
  total_matching: number
  /** After removing do-not-contact and recently messaged customers. */
  sendable: number
  recipients: WaBulkRecipient[]
  excluded: { do_not_contact: number; recently_messaged: number }
  category: WaCategory
  per_message: number
  cost: number
}

export interface WaSendPayload {
  customer_id?: number | null
  phone?: string
  vehicle_id?: number | null
  cycle_id?: number | null
  kind: WaKind
  template_key: string | null
  language: MessageLanguage
  text: string
  mode: WaMode
  free_form?: boolean
}

export interface WaSendResponse {
  message: WaMessage
  warnings: string[]
}

export interface WaBulkSendPayload {
  segment: WaSegment
  template_key: string
  language: MessageLanguage
  when: 'now' | 'tomorrow'
}

export interface WaBulkSendResult {
  created: number
  scheduled: number
  skipped: number
}

export interface TodayWhatsApp {
  status: WaStatus
  mode: WaMode
  sent_at: string
  replied: boolean
  tag: WaReplyTag | null
}

/* ------------------------------------------------------------- voice calls */

export type VoiceStatus = 'scheduled' | 'ringing' | 'in_call' | 'answered' | 'no_answer' | 'busy' | 'failed'
export type VoiceOutcome = 'booking_requested' | 'opted_out' | 'listened' | 'none'
export type VoiceChecklistKey = 'kyc' | 'number' | 'consent' | 'scripts' | 'test_call'
export type AiChecklistKey = 'benchmark' | 'flows' | 'recording_consent' | 'handover'

export interface VoiceConfig {
  connected: boolean
  provider_name: string
  caller_number: string
  owner_voice: 'recorded' | 'generated' | 'none'
  consent: boolean
  consent_by: string
  consent_at: string | null
  whatsapp_fallback: boolean
  max_retries: number
  /** Calls outside these hours are refused (India allows reminder calls only in daytime hours). */
  calling_start: string
  calling_end: string
  enforce_hours: boolean
  concurrent_calls: number
  rate_per_minute: number
  rate_unanswered: number
  checklist: Record<VoiceChecklistKey, boolean>
  ai: { enabled: boolean; checklist: Record<AiChecklistKey, boolean> }
}

export interface VoiceCounters {
  placed: number
  answered: number
  pressed_1: number
  opted_out: number
  no_answer: number
  fallback_sent: number
}

export interface VoiceOverview {
  config: VoiceConfig
  counters: VoiceCounters
  cost_month: number
  answer_rate: number
  booking_requests: number
}

export interface VoiceCall {
  id: number
  customer: CustomerRef | null
  phone: string
  vehicle: VehicleRef | null
  cycle: { id: number; due_date: string; status: CycleStatus; booked_date: string | null } | null
  script_name: string
  language: MessageLanguage
  status: VoiceStatus
  key: '1' | '9' | null
  outcome: VoiceOutcome
  duration_s: number
  cost: number
  started_at: string
  attempt: number
  fallback: 'none' | 'pending' | 'sent'
  user_name: string
}

export interface VoiceScript {
  id: number
  key: string
  name: string
  text_en: string
  text_ml: string
  system: boolean
  seconds_est: number
  uses_30d: number
}

export interface VoiceScriptPayload {
  name: string
  text_en: string
  text_ml: string
}

export interface VoiceCampaignRecipient {
  customer: CustomerRef
  vehicle: VehicleRef | null
  cycle_id: number | null
  due_date: string | null
  text: string
}

export interface VoiceCampaignPreview {
  segment: WaSegment
  total_matching: number
  sendable: number
  excluded: { do_not_contact: number; recently_called: number }
  recipients: VoiceCampaignRecipient[]
  seconds_est: number
  estimate: { answered: number; calls_cost: number; fallback_cost: number; total: number }
}

export interface VoiceCampaignPayload {
  segment: WaSegment
  script_key: string
  language: MessageLanguage
  when: 'now' | 'tomorrow'
}

export interface VoiceCampaignResult {
  calls: number
  scheduled: number
  skipped: number
}

export interface VoiceChatPayload {
  customer_id?: number | null
  text: string
  language: MessageLanguage
  context?: { offered_slot?: string | null; misses?: number }
}

export interface VoiceChatTool {
  name: string
  args: string
  result: string
}

export interface VoiceChatReply {
  reply: string
  intent: string
  confident: boolean
  tools: VoiceChatTool[]
  handover: boolean
  offered_slot: string | null
  misses: number
}

export interface TodayVoice {
  status: VoiceStatus
  key: '1' | '9' | null
  outcome: VoiceOutcome
  at: string
}
