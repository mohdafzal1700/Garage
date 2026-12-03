import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/endpoints'
import type { MessageLanguage, VoiceCampaignPayload, VoiceChatPayload, VoiceConfig, VoiceScriptPayload, WaSegment } from '@/lib/api/types'
import { invalidateVoice, qk } from '@/lib/query-client'

/** Calls ring, connect and finish by themselves, so these refresh while a page is open. */
const LIVE_MS = 4000

export function useVoiceOverview() {
  return useQuery({ queryKey: qk.voiceOverview, queryFn: api.voice.overview, refetchInterval: LIVE_MS })
}

export function useVoiceCalls(status: string, search: string) {
  return useInfiniteQuery({
    queryKey: qk.voiceCalls({ status, search }),
    queryFn: ({ pageParam }) => api.voice.calls({ status, search, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
    refetchInterval: LIVE_MS,
  })
}

export function useVoiceScripts() {
  return useQuery({ queryKey: qk.voiceScripts, queryFn: api.voice.scripts })
}

export function useVoicePreview(params: { segment: WaSegment; script_key: string; language: MessageLanguage }, enabled: boolean) {
  return useQuery({
    queryKey: qk.voicePreview(params),
    queryFn: () => api.voice.preview(params),
    enabled: enabled && !!params.script_key,
    placeholderData: keepPreviousData,
  })
}

export function useStartCampaign() {
  return useMutation({ mutationFn: (payload: VoiceCampaignPayload) => api.voice.start(payload), onSuccess: () => void invalidateVoice() })
}

export function useCreateScript() {
  return useMutation({ mutationFn: (payload: VoiceScriptPayload) => api.voice.createScript(payload), onSuccess: () => void invalidateVoice() })
}

export function useUpdateScript() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<VoiceScriptPayload> }) => api.voice.updateScript(id, payload),
    onSuccess: () => void invalidateVoice(),
  })
}

export function useUpdateVoiceConfig() {
  return useMutation({ mutationFn: (payload: Partial<VoiceConfig>) => api.voice.updateConfig(payload), onSuccess: () => void invalidateVoice() })
}

export function useConverse() {
  return useMutation({ mutationFn: (payload: VoiceChatPayload) => api.voice.converse(payload) })
}
