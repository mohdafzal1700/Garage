import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/endpoints'
import type { BusinessSettings, NewMemberPayload, Role } from '@/lib/api/types'
import { invalidateOperational, qk, queryClient } from '@/lib/query-client'

export function useMonthlyReport(month: string, enabled = true) {
  // Keep the previous month on screen while the next one loads (no layout jump).
  return useQuery({
    queryKey: qk.report(month),
    queryFn: () => api.reports.monthly(month),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useSettings() {
  return useQuery({ queryKey: qk.settings, queryFn: api.settings.get, staleTime: 5 * 60_000 })
}

export function useUpdateSettings() {
  return useMutation({
    mutationFn: (payload: Partial<BusinessSettings>) => api.settings.update(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(qk.settings, data)
      void queryClient.invalidateQueries({ queryKey: qk.me })
      void invalidateOperational()
    },
  })
}

export function useStaff(enabled = true) {
  return useQuery({ queryKey: qk.staff, queryFn: api.staff.list, enabled })
}

export function useCreateStaff() {
  return useMutation({
    mutationFn: (payload: NewMemberPayload) => api.staff.create(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.staff }),
  })
}

export function useUpdateStaff() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: { role?: Role; is_active?: boolean } }) =>
      api.staff.update(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.staff }),
  })
}

export function useImportPreview() {
  return useMutation({ mutationFn: (file: File) => api.imports.preview(file) })
}

export function useImportCommit() {
  return useMutation({
    mutationFn: (id: string) => api.imports.commit(id),
    onSuccess: () => void invalidateOperational(),
  })
}

export function useResetDemo() {
  return useMutation({
    mutationFn: api.demo.reset,
    onSuccess: async () => {
      await queryClient.invalidateQueries()
    },
  })
}
