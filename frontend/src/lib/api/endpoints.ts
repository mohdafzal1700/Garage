import { request } from './client'
import type {
  BusinessSettings,
  CompleteJobPayload,
  CompleteJobResponse,
  CustomerDetail,
  CustomerFilter,
  CustomerHistory,
  CustomerListItem,
  CycleDetail,
  DuplicateCheck,
  FollowUpPayload,
  ImportPreview,
  ImportResult,
  JobCard,
  JobCardCounts,
  JobCardPayload,
  JobCardUpdatePayload,
  JobStatus,
  LoginPayload,
  Me,
  Member,
  MonthlyReport,
  NewCustomerPayload,
  NewMemberPayload,
  NewVehiclePayload,
  Paginated,
  Role,
  SchedulePayload,
  ServiceCycle,
  TodayResponse,
  UpdateCustomerPayload,
  Vehicle,
  VehicleSearchResult,
  WaBulkPreview,
  WaBulkSendPayload,
  WaBulkSendResult,
  WaConfig,
  WaEventRule,
  WaMessage,
  WaOverview,
  WaSegment,
  WaSendPayload,
  WaSendResponse,
  WaTemplate,
  WaTemplatePayload,
  WaThread,
  WaThreadDetail,
  VoiceCall,
  VoiceCampaignPayload,
  VoiceCampaignPreview,
  VoiceCampaignResult,
  VoiceChatPayload,
  VoiceChatReply,
  VoiceConfig,
  VoiceOverview,
  VoiceScript,
  VoiceScriptPayload,
} from './types'
import type { MessageLanguage } from './types'

/**
 * Every endpoint the UI uses. URLs follow DRF router conventions with trailing
 * slashes (Django APPEND_SLASH). See README → "API contract".
 */
export const api = {
  auth: {
    csrf: () => request<void>('/auth/csrf/'),
    login: (payload: LoginPayload) => request<Me>('/auth/login/', { method: 'POST', body: payload }),
    logout: () => request<void>('/auth/logout/', { method: 'POST' }),
    me: () => request<Me>('/auth/me/'),
  },

  today: {
    get: () => request<TodayResponse>('/today/'),
  },

  customers: {
    list: (params: { search?: string; filter?: CustomerFilter; page?: number }) =>
      request<Paginated<CustomerListItem>>('/customers/', { query: params }),
    get: (id: number) => request<CustomerDetail>(`/customers/${id}/`),
    create: (payload: NewCustomerPayload) =>
      request<CustomerDetail>('/customers/', { method: 'POST', body: payload }),
    update: (id: number, payload: UpdateCustomerPayload) =>
      request<CustomerDetail>(`/customers/${id}/`, { method: 'PATCH', body: payload }),
    remove: (id: number) => request<void>(`/customers/${id}/`, { method: 'DELETE' }),
    history: (id: number) => request<CustomerHistory>(`/customers/${id}/history/`),
    checkDuplicate: (params: { phone?: string; registration_number?: string }) =>
      request<DuplicateCheck>('/customers/check-duplicate/', { query: params }),
    exportOne: (id: number) => request<Blob>(`/customers/${id}/export/`, { responseType: 'blob' }),
    exportAll: () => request<Blob>('/customers/export/', { responseType: 'blob' }),
  },

  vehicles: {
    search: (search: string) => request<VehicleSearchResult[]>('/vehicles/', { query: { search } }),
    create: (payload: NewVehiclePayload & { customer: number }) =>
      request<Vehicle>('/vehicles/', { method: 'POST', body: payload }),
  },

  schedules: {
    update: (id: number, payload: SchedulePayload) =>
      request<Vehicle>(`/schedules/${id}/`, { method: 'PATCH', body: payload }),
  },

  cycles: {
    get: (id: number) => request<CycleDetail>(`/cycles/${id}/`),
    recordFollowUp: (id: number, payload: FollowUpPayload) =>
      request<ServiceCycle>(`/cycles/${id}/followups/`, { method: 'POST', body: payload }),
  },

  jobCards: {
    list: (params: { status?: JobStatus; search?: string; page?: number; page_size?: number }) =>
      request<Paginated<JobCard>>('/job-cards/', { query: params }),
    counts: () => request<JobCardCounts>('/job-cards/counts/'),
    get: (id: number) => request<JobCard>(`/job-cards/${id}/`),
    create: (payload: JobCardPayload) => request<JobCard>('/job-cards/', { method: 'POST', body: payload }),
    update: (id: number, payload: JobCardUpdatePayload) =>
      request<JobCard>(`/job-cards/${id}/`, { method: 'PATCH', body: payload }),
    complete: (id: number, payload: CompleteJobPayload) =>
      request<CompleteJobResponse>(`/job-cards/${id}/complete/`, { method: 'POST', body: payload }),
  },

  reports: {
    monthly: (month: string) => request<MonthlyReport>('/reports/monthly/', { query: { month } }),
  },

  settings: {
    get: () => request<BusinessSettings>('/settings/'),
    update: (payload: Partial<BusinessSettings>) =>
      request<BusinessSettings>('/settings/', { method: 'PATCH', body: payload }),
  },

  staff: {
    list: () => request<Member[]>('/staff/'),
    create: (payload: NewMemberPayload) => request<Member>('/staff/', { method: 'POST', body: payload }),
    update: (id: number, payload: { role?: Role; is_active?: boolean }) =>
      request<Member>(`/staff/${id}/`, { method: 'PATCH', body: payload }),
  },

  imports: {
    template: () => request<Blob>('/imports/template/', { responseType: 'blob' }),
    preview: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return request<ImportPreview>('/imports/preview/', { method: 'POST', body: form })
    },
    commit: (id: string) => request<ImportResult>(`/imports/${id}/commit/`, { method: 'POST', body: {} }),
  },

  whatsapp: {
    overview: (month?: string) => request<WaOverview>('/whatsapp/overview/', { query: { month } }),
    messages: (params: { status?: string; search?: string; customer?: number; page?: number }) =>
      request<Paginated<WaMessage>>('/whatsapp/messages/', { query: params }),
    send: (payload: WaSendPayload) => request<WaSendResponse>('/whatsapp/messages/', { method: 'POST', body: payload }),
    window: (customerId: number) =>
      request<{ window_open: boolean; window_closes_at: string | null }>(`/whatsapp/window/${customerId}/`),
    bulkPreview: (params: { segment: WaSegment; template_key: string; language: MessageLanguage }) =>
      request<WaBulkPreview>('/whatsapp/bulk/preview/', { query: params }),
    bulkSend: (payload: WaBulkSendPayload) =>
      request<WaBulkSendResult>('/whatsapp/bulk/send/', { method: 'POST', body: payload }),
    threads: () => request<WaThread[]>('/whatsapp/threads/'),
    thread: (customerId: number) => request<WaThreadDetail>(`/whatsapp/threads/${customerId}/`),
    markRead: (customerId: number) => request<void>(`/whatsapp/threads/${customerId}/read/`, { method: 'POST', body: {} }),
    templates: () => request<WaTemplate[]>('/whatsapp/templates/'),
    createTemplate: (payload: WaTemplatePayload) =>
      request<WaTemplate>('/whatsapp/templates/', { method: 'POST', body: payload }),
    updateTemplate: (id: number, payload: Partial<WaTemplatePayload>) =>
      request<WaTemplate>(`/whatsapp/templates/${id}/`, { method: 'PATCH', body: payload }),
    events: () => request<WaEventRule[]>('/whatsapp/events/'),
    updateEvent: (key: string, payload: { enabled?: boolean; days?: number; template_key?: string | null }) =>
      request<WaEventRule[]>(`/whatsapp/events/${key}/`, { method: 'PATCH', body: payload }),
    updateConfig: (payload: Partial<WaConfig>) => request<WaConfig>('/whatsapp/config/', { method: 'PATCH', body: payload }),
  },

  voice: {
    overview: () => request<VoiceOverview>('/voice/overview/'),
    calls: (params: { status?: string; search?: string; page?: number }) =>
      request<Paginated<VoiceCall>>('/voice/calls/', { query: params }),
    preview: (params: { segment: WaSegment; script_key: string; language: MessageLanguage }) =>
      request<VoiceCampaignPreview>('/voice/campaign/preview/', { query: params }),
    start: (payload: VoiceCampaignPayload) =>
      request<VoiceCampaignResult>('/voice/campaign/start/', { method: 'POST', body: payload }),
    scripts: () => request<VoiceScript[]>('/voice/scripts/'),
    createScript: (payload: VoiceScriptPayload) => request<VoiceScript>('/voice/scripts/', { method: 'POST', body: payload }),
    updateScript: (id: number, payload: Partial<VoiceScriptPayload>) =>
      request<VoiceScript>(`/voice/scripts/${id}/`, { method: 'PATCH', body: payload }),
    updateConfig: (payload: Partial<VoiceConfig>) => request<VoiceConfig>('/voice/config/', { method: 'PATCH', body: payload }),
    converse: (payload: VoiceChatPayload) => request<VoiceChatReply>('/voice/conversation/', { method: 'POST', body: payload }),
  },

  /** Demo backend only. */
  demo: {
    reset: () => request<void>('/demo/reset/', { method: 'POST' }),
    sampleImport: () => request<Blob>('/demo/sample-import/', { responseType: 'blob' }),
  },
}
