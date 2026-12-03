import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/endpoints'
import type {
  MessageLanguage,
  WaBulkSendPayload,
  WaConfig,
  WaSegment,
  WaSendPayload,
  WaTemplatePayload,
} from '@/lib/api/types'
import { invalidateWhatsApp, qk } from '@/lib/query-client'

/** Delivery status moves on its own (sent, delivered, read, replies), so these refresh while open. */
const LIVE_MS = 5000

export function useWaOverview(month?: string) {
  return useQuery({
    queryKey: qk.waOverview(month ?? 'now'),
    queryFn: () => api.whatsapp.overview(month),
    refetchInterval: LIVE_MS,
  })
}

export function useWaMessages(status: string, search: string, customer = 0) {
  return useInfiniteQuery({
    queryKey: qk.waMessages({ status, search, customer }),
    queryFn: ({ pageParam }) => api.whatsapp.messages({ status, search, customer, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
    refetchInterval: LIVE_MS,
  })
}

export function useWaThreads() {
  return useQuery({ queryKey: qk.waThreads, queryFn: api.whatsapp.threads, refetchInterval: LIVE_MS })
}

export function useWaThread(customerId: number | null) {
  return useQuery({
    queryKey: qk.waThread(customerId ?? 0),
    queryFn: () => api.whatsapp.thread(customerId ?? 0),
    enabled: !!customerId,
    refetchInterval: LIVE_MS,
  })
}

/** Is the 24-hour reply window open for this customer? (Free-form messages need it.) */
export function useWaWindow(customerId: number | null) {
  return useQuery({
    queryKey: qk.waWindow(customerId ?? 0),
    queryFn: () => api.whatsapp.window(customerId ?? 0),
    enabled: !!customerId,
    refetchInterval: LIVE_MS,
  })
}

export function useWaTemplates() {
  return useQuery({
    queryKey: qk.waTemplates,
    queryFn: api.whatsapp.templates,
    // A template waits for approval for a few seconds; poll until it settles.
    refetchInterval: (query) => (query.state.data?.some((t) => t.status === 'pending') ? 2000 : false),
  })
}

export function useWaEvents() {
  return useQuery({ queryKey: qk.waEvents, queryFn: api.whatsapp.events })
}

export function useWaBulkPreview(params: { segment: WaSegment; template_key: string; language: MessageLanguage }, enabled: boolean) {
  return useQuery({
    queryKey: qk.waBulk(params),
    queryFn: () => api.whatsapp.bulkPreview(params),
    enabled: enabled && !!params.template_key,
    placeholderData: keepPreviousData,
  })
}

export function useSendWhatsApp() {
  return useMutation({
    mutationFn: (payload: WaSendPayload) => api.whatsapp.send(payload),
    onSuccess: () => void invalidateWhatsApp(),
  })
}

export function useBulkSend() {
  return useMutation({
    mutationFn: (payload: WaBulkSendPayload) => api.whatsapp.bulkSend(payload),
    onSuccess: () => void invalidateWhatsApp(),
  })
}

export function useMarkThreadRead() {
  return useMutation({
    mutationFn: (customerId: number) => api.whatsapp.markRead(customerId),
    onSuccess: () => void invalidateWhatsApp(),
  })
}

export function useCreateTemplate() {
  return useMutation({
    mutationFn: (payload: WaTemplatePayload) => api.whatsapp.createTemplate(payload),
    onSuccess: () => void invalidateWhatsApp(),
  })
}

export function useUpdateTemplate() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<WaTemplatePayload> }) => api.whatsapp.updateTemplate(id, payload),
    onSuccess: () => void invalidateWhatsApp(),
  })
}

export function useUpdateEvent() {
  return useMutation({
    mutationFn: ({ key, payload }: { key: string; payload: { enabled?: boolean; days?: number; template_key?: string | null } }) =>
      api.whatsapp.updateEvent(key, payload),
    onSuccess: () => void invalidateWhatsApp(),
  })
}

export function useUpdateWaConfig() {
  return useMutation({
    mutationFn: (payload: Partial<WaConfig>) => api.whatsapp.updateConfig(payload),
    onSuccess: () => void invalidateWhatsApp(),
  })
}
