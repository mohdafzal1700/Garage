/** Default WhatsApp settings, automatic-message rules and approved templates for a new garage. */
import type { WaConfig, WaEventKey } from '@/lib/api/types'
import { DEFAULT_TEMPLATE_EN, DEFAULT_TEMPLATE_ML } from '@/lib/whatsapp'
import type { DbBusiness, DbWaTemplate } from './schema'

export function defaultWaConfig(phone: string): WaConfig {
  return {
    mode: 'api',
    connected: true,
    number: phone,
    vendor: 'vendor',
    vendor_name: 'WATI (demo)',
    payer: 'garage',
    quality: 'green',
    daily_limit: 250,
    // Planning rates for India in 2026. Confirm current rates with Meta or your provider.
    rate_utility: 0.115,
    rate_marketing: 0.86,
    quiet_start: '21:00',
    quiet_end: '09:00',
    frequency_cap_days: 7,
    checklist: {
      business_verified: true,
      number_ready: true,
      templates_approved: true,
      payment_method: true,
      webhook: true,
    },
  }
}

export const WA_EVENT_META: Record<WaEventKey, { title: string; description: string; unit: string }> = {
  reminder_before_due: {
    title: 'Service reminder',
    description: 'Send the due-date reminder before the service is due (and for anyone already overdue).',
    unit: 'days before the due date',
  },
  thank_you_after_service: {
    title: 'Thank-you after service',
    description: 'Send a short thank-you when a job card is completed.',
    unit: 'days after completion',
  },
  missed_booking: {
    title: 'Missed booking',
    description: "Message customers who booked but did not come, offering a new day.",
    unit: 'days after the booked day',
  },
  no_reply_call_task: {
    title: 'No reply: call task',
    description: 'If a customer has not replied, put them on the Today list as a call.',
    unit: 'days without a reply',
  },
  seasonal_offer: {
    title: 'Seasonal offer (poster)',
    description: 'A poster-style marketing message, for example before the monsoon. Costs the marketing rate.',
    unit: 'days before the season',
  },
}

export const WA_EVENT_ORDER: WaEventKey[] = [
  'reminder_before_due',
  'thank_you_after_service',
  'missed_booking',
  'no_reply_call_task',
  'seasonal_offer',
]

export const defaultWaEvents = (): DbBusiness['wa_events'] => ({
  reminder_before_due: { enabled: true, days: 7, template_key: 'due_reminder' },
  thank_you_after_service: { enabled: true, days: 0, template_key: 'thank_you' },
  missed_booking: { enabled: true, days: 1, template_key: 'missed_booking' },
  no_reply_call_task: { enabled: true, days: 3, template_key: null },
  seasonal_offer: { enabled: false, days: 14, template_key: 'poster_monsoon' },
})

type TemplateSeed = Omit<DbWaTemplate, 'id' | 'business_id' | 'created_at' | 'submitted_at'>

// Please have a native speaker review the Malayalam before using it with customers.
export const DEFAULT_TEMPLATES: TemplateSeed[] = [
  {
    key: 'due_reminder',
    name: 'Service due reminder',
    kind: 'due_reminder',
    category: 'utility',
    requested_category: 'utility',
    reclassified: false,
    status: 'approved',
    rejection_reason: '',
    text_en: DEFAULT_TEMPLATE_EN,
    text_ml: DEFAULT_TEMPLATE_ML,
    has_image: false,
    image_title: '',
    system: true,
  },
  {
    key: 'thank_you',
    name: 'Thank-you after service',
    kind: 'thank_you',
    category: 'utility',
    requested_category: 'utility',
    reclassified: false,
    status: 'approved',
    rejection_reason: '',
    text_en:
      'Hello {customer}, thank you for visiting {garage}. Your {vehicle} ({reg_no}) service is complete. We will remind you when the next one is due. Call us: {garage_phone}',
    text_ml:
      'നമസ്കാരം {customer}, {garage}-ൽ വന്നതിന് നന്ദി. നിങ്ങളുടെ {vehicle} ({reg_no}) സർവീസ് പൂർത്തിയായി. അടുത്ത സർവീസ് സമയമാകുമ്പോൾ ഞങ്ങൾ അറിയിക്കാം. വിളിക്കൂ: {garage_phone}',
    has_image: false,
    image_title: '',
    system: false,
  },
  {
    key: 'missed_booking',
    name: 'Missed booking',
    kind: 'followup',
    category: 'utility',
    requested_category: 'utility',
    reclassified: false,
    status: 'approved',
    rejection_reason: '',
    text_en:
      'Hello {customer}, we missed you at {garage} for your {vehicle} ({reg_no}) service. Reply with a new day and we will book it. Call us: {garage_phone}',
    text_ml:
      'നമസ്കാരം {customer}, {vehicle} ({reg_no}) സർവീസിനായി നിങ്ങളെ കണ്ടില്ല. പുതിയ ദിവസം അറിയിച്ചാൽ ബുക്ക് ചെയ്യാം. വിളിക്കൂ: {garage_phone}',
    has_image: false,
    image_title: '',
    system: false,
  },
  {
    key: 'tried_to_call',
    name: 'We tried to call you',
    kind: 'followup',
    category: 'utility',
    requested_category: 'utility',
    reclassified: false,
    status: 'approved',
    rejection_reason: '',
    text_en:
      'Hello {customer}, we tried to call you from {garage} about your {vehicle} ({reg_no}) service due on {due_date}. Reply with a good time to call. {garage_phone}',
    text_ml:
      'നമസ്കാരം {customer}, {vehicle} ({reg_no}) സർവീസ് {due_date}-ന് ആയതിനാൽ {garage}-ൽ നിന്ന് വിളിച്ചിരുന്നു. വിളിക്കാൻ സൗകര്യമുള്ള സമയം അറിയിക്കൂ. {garage_phone}',
    has_image: false,
    image_title: '',
    system: false,
  },
  {
    key: 'booking_info',
    name: 'Booking and location',
    kind: 'link',
    category: 'utility',
    requested_category: 'utility',
    reclassified: false,
    status: 'approved',
    rejection_reason: '',
    text_en:
      'Hello {customer}, to book your {vehicle} ({reg_no}) service at {garage}, reply with a day and time. For the location and timings call {garage_phone}.',
    text_ml:
      'നമസ്കാരം {customer}, {garage}-ൽ {vehicle} ({reg_no}) സർവീസ് ബുക്ക് ചെയ്യാൻ ദിവസവും സമയവും അറിയിക്കൂ. സ്ഥലത്തിനും സമയത്തിനും വിളിക്കൂ: {garage_phone}.',
    has_image: false,
    image_title: '',
    system: false,
  },
  {
    key: 'poster_brakes',
    name: 'Poster: brake check',
    kind: 'poster',
    category: 'marketing',
    requested_category: 'marketing',
    reclassified: false,
    status: 'approved',
    rejection_reason: '',
    text_en:
      'Brakes squealing or the pedal feeling soft, {customer}? Worn brake pads make the car take longer to stop. Get a brake check with any service at {garage} this month. Reply BOOK or call {garage_phone}',
    text_ml:
      'ബ്രേക്കിന് ശബ്ദമുണ്ടോ, {customer}? തേഞ്ഞ ബ്രേക്ക് പാഡ് വാഹനം നിർത്താൻ കൂടുതൽ ദൂരം എടുപ്പിക്കും. ഈ മാസം ഏത് സർവീസിനൊപ്പവും {garage}-ൽ ബ്രേക്ക് പരിശോധന. ബുക്ക് ചെയ്യാൻ വിളിക്കൂ: {garage_phone}',
    has_image: true,
    image_title: 'Brakes squealing?',
    system: false,
  },
  {
    key: 'poster_monsoon',
    name: 'Poster: monsoon check-up',
    kind: 'poster',
    category: 'marketing',
    requested_category: 'marketing',
    reclassified: false,
    status: 'approved',
    rejection_reason: '',
    text_en:
      'The monsoon is here, {customer}. Wipers, tyres and brakes decide how safe you are on wet roads. Book a monsoon check-up at {garage} and drive safe. Call {garage_phone}',
    text_ml:
      'മഴക്കാലമായി, {customer}. നനഞ്ഞ റോഡിൽ വൈപ്പർ, ടയർ, ബ്രേക്ക് എന്നിവയാണ് സുരക്ഷ തീരുമാനിക്കുന്നത്. {garage}-ൽ മൺസൂൺ ചെക്ക്-അപ്പ് ബുക്ക് ചെയ്യൂ. വിളിക്കൂ: {garage_phone}',
    has_image: true,
    image_title: 'Monsoon is here',
    system: false,
  },
  {
    key: 'offer_everyone',
    name: 'Offer: free service for everyone',
    kind: 'poster',
    category: 'marketing',
    requested_category: 'marketing',
    reclassified: false,
    status: 'rejected',
    rejection_reason: "Contains a claim that can mislead ('100% free for everyone'). Reword it and submit again.",
    text_en: '100% free service for everyone this week at {garage}! Call {garage_phone}',
    text_ml: '',
    has_image: true,
    image_title: 'Free service',
    system: false,
  },
]
