import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/endpoints'
import type {
  CompleteJobPayload,
  CustomerFilter,
  FollowUpPayload,
  JobCardPayload,
  JobCardUpdatePayload,
  JobStatus,
  NewCustomerPayload,
  NewVehiclePayload,
  SchedulePayload,
  TodayItem,
  TodayResponse,
  UpdateCustomerPayload,
} from '@/lib/api/types'
import { invalidateOperational, qk, queryClient } from '@/lib/query-client'

/* ------------------------------------------------------------------ today */

export function useToday() {
  // No task queue needed: Today is computed from dates whenever it is opened.
  return useQuery({ queryKey: qk.today, queryFn: api.today.get, refetchInterval: 60_000 })
}

/* -------------------------------------------------------------- customers */

export function useCustomers(search: string, filter: CustomerFilter) {
  return useInfiniteQuery({
    queryKey: qk.customers({ search, filter }),
    queryFn: ({ pageParam }) => api.customers.list({ search, filter, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
  })
}

export function useCustomer(id: number) {
  return useQuery({ queryKey: qk.customer(id), queryFn: () => api.customers.get(id), enabled: id > 0 })
}

export function useCustomerHistory(id: number) {
  return useQuery({ queryKey: qk.customerHistory(id), queryFn: () => api.customers.history(id), enabled: id > 0 })
}

export function useDuplicateCheck(params: { phone?: string; registration_number?: string }, enabled: boolean) {
  return useQuery({
    queryKey: qk.duplicate(params),
    queryFn: () => api.customers.checkDuplicate(params),
    enabled,
    staleTime: 10_000,
  })
}

export function useCreateCustomer() {
  return useMutation({
    mutationFn: (payload: NewCustomerPayload) => api.customers.create(payload),
    onSuccess: () => void invalidateOperational(),
  })
}

export function useUpdateCustomer(id: number) {
  return useMutation({
    mutationFn: (payload: UpdateCustomerPayload) => api.customers.update(id, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(qk.customer(id), data)
      void invalidateOperational()
    },
  })
}

export function useDeleteCustomer() {
  return useMutation({
    mutationFn: (id: number) => api.customers.remove(id),
    onSuccess: (_d, id) => {
      queryClient.removeQueries({ queryKey: qk.customer(id) })
      void invalidateOperational()
    },
  })
}

export function useAddVehicle() {
  return useMutation({
    mutationFn: (payload: NewVehiclePayload & { customer: number }) => api.vehicles.create(payload),
    onSuccess: () => void invalidateOperational(),
  })
}

export function useUpdateSchedule() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: SchedulePayload }) => api.schedules.update(id, payload),
    onSuccess: () => void invalidateOperational(),
  })
}

export function useVehicleSearch(search: string, enabled = true) {
  return useQuery({
    queryKey: qk.vehicleSearch(search),
    queryFn: () => api.vehicles.search(search),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/* -------------------------------------------------------------- follow-up */

export function useCycle(id: number | null) {
  return useQuery({ queryKey: qk.cycle(id ?? 0), queryFn: () => api.cycles.get(id ?? 0), enabled: !!id })
}

export function useRecordFollowUp() {
  return useMutation({
    mutationFn: ({ cycleId, payload }: { cycleId: number; payload: FollowUpPayload }) =>
      api.cycles.recordFollowUp(cycleId, payload),
    // Optimistic: the card leaves the Today list immediately.
    onMutate: async ({ cycleId }) => {
      await queryClient.cancelQueries({ queryKey: qk.today })
      const previous = queryClient.getQueryData<TodayResponse>(qk.today)
      if (previous) {
        const strip = (items: TodayItem[]) => items.filter((i) => i.cycle_id !== cycleId)
        queryClient.setQueryData<TodayResponse>(qk.today, {
          ...previous,
          overdue: strip(previous.overdue),
          callbacks: strip(previous.callbacks),
          arriving: strip(previous.arriving),
          upcoming: strip(previous.upcoming),
          done_today: previous.done_today + 1,
        })
      }
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(qk.today, context.previous)
    },
    onSettled: () => void invalidateOperational(),
  })
}

/* -------------------------------------------------------------- job cards */

export function useJobCards(status: JobStatus, search: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.jobCards({ status, search }),
    queryFn: ({ pageParam }) => api.jobCards.list({ status, search, page: pageParam, page_size: 30 }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useJobCardCounts() {
  return useQuery({ queryKey: qk.jobCardCounts, queryFn: api.jobCards.counts })
}

export function useJobCard(id: number | null) {
  return useQuery({ queryKey: qk.jobCard(id ?? 0), queryFn: () => api.jobCards.get(id ?? 0), enabled: !!id })
}

export function useCreateJobCard() {
  return useMutation({
    mutationFn: (payload: JobCardPayload) => api.jobCards.create(payload),
    onSuccess: () => void invalidateOperational(),
  })
}

export function useUpdateJobCard() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: JobCardUpdatePayload }) => api.jobCards.update(id, payload),
    onSuccess: (job) => {
      queryClient.setQueryData(qk.jobCard(job.id), job)
      void invalidateOperational()
    },
  })
}

export function useCompleteJobCard() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: CompleteJobPayload }) => api.jobCards.complete(id, payload),
    onSuccess: (res) => {
      queryClient.setQueryData(qk.jobCard(res.job_card.id), res.job_card)
      void invalidateOperational()
    },
  })
}
