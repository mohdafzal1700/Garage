import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '@/lib/api/endpoints'
import type { LoginPayload } from '@/lib/api/types'
import { qk, queryClient } from '@/lib/query-client'

export function useMe() {
  return useQuery({ queryKey: qk.me, queryFn: api.auth.me, retry: false, staleTime: 5 * 60_000 })
}

export function useIsOwner() {
  return useMe().data?.role === 'owner'
}

export function useLogin() {
  return useMutation({
    mutationFn: async (payload: LoginPayload) => {
      await api.auth.csrf() // make sure Django has set the csrftoken cookie
      return api.auth.login(payload)
    },
    onSuccess: (me) => {
      queryClient.clear()
      queryClient.setQueryData(qk.me, me)
    },
  })
}

export function useLogout() {
  const navigate = useNavigate()
  return useMutation({
    mutationFn: api.auth.logout,
    onSettled: () => {
      navigate('/login', { replace: true })
      queryClient.clear()
    },
  })
}
