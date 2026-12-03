import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api/client'
import type { CustomerFilter, JobStatus, MessageLanguage, WaSegment } from './api/types'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
        return failureCount < 2
      },
    },
    mutations: { retry: false },
  },
})

export const qk = {
  me: ['me'] as const,
  today: ['today'] as const,
  customers: (params: { search: string; filter: CustomerFilter }) => ['customers', params] as const,
  customer: (id: number) => ['customer', id] as const,
  customerHistory: (id: number) => ['customer', id, 'history'] as const,
  duplicate: (params: { phone?: string; registration_number?: string }) => ['duplicate', params] as const,
  vehicleSearch: (search: string) => ['vehicles', search] as const,
  cycle: (id: number) => ['cycle', id] as const,
  jobCards: (params: { status: JobStatus; search: string }) => ['job-cards', params] as const,
  jobCard: (id: number) => ['job-card', id] as const,
  jobCardCounts: ['job-cards', 'counts'] as const,
  report: (month: string) => ['report', month] as const,
  settings: ['settings'] as const,
  staff: ['staff'] as const,
  waOverview: (month: string) => ['wa', 'overview', month] as const,
  waMessages: (params: { status: string; search: string; customer: number }) => ['wa', 'messages', params] as const,
  waThreads: ['wa', 'threads'] as const,
  waThread: (customerId: number) => ['wa', 'thread', customerId] as const,
  waWindow: (customerId: number) => ['wa', 'window', customerId] as const,
  waTemplates: ['wa', 'templates'] as const,
  waEvents: ['wa', 'events'] as const,
  voiceOverview: ['voice', 'overview'] as const,
  voiceCalls: (params: { status: string; search: string }) => ['voice', 'calls', params] as const,
  voiceScripts: ['voice', 'scripts'] as const,
  voicePreview: (params: { segment: WaSegment; script_key: string; language: MessageLanguage }) => ['voice', 'preview', params] as const,
  waBulk: (params: { segment: WaSegment; template_key: string; language: MessageLanguage }) => ['wa', 'bulk', params] as const,
}

/** After a voice write, refresh every voice view, the WhatsApp views (fallback messages) and Today. */
export function invalidateVoice() {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['voice'] }),
    queryClient.invalidateQueries({ queryKey: ['wa'] }),
    queryClient.invalidateQueries({ queryKey: ['today'] }),
    queryClient.invalidateQueries({ queryKey: ['customers'] }),
  ])
}

/** After a WhatsApp write, refresh every WhatsApp view and the Today chips. */
export function invalidateWhatsApp() {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['wa'] }),
    queryClient.invalidateQueries({ queryKey: ['today'] }),
    queryClient.invalidateQueries({ queryKey: ['customers'] }),
  ])
}

/** After any write that changes follow-up state, refresh every dependent view. */
export function invalidateOperational() {
  const keys = [['today'], ['customers'], ['customer'], ['cycle'], ['job-cards'], ['job-card'], ['report'], ['vehicles']]
  return Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}
