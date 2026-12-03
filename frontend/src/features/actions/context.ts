import { createContext, useContext } from 'react'
import type {
  Channel,
  CustomerRef,
  CycleStatus,
  ServiceSchedule,
  VehicleRef,
  VehicleSearchResult,
} from '@/lib/api/types'

/** Everything the follow-up panel needs to show one open service cycle. */
export interface FollowUpTarget {
  cycle_id: number
  customer: CustomerRef
  vehicle: VehicleRef
  due_date: string
  status: CycleStatus
  booked_date: string | null
  missed_booking?: boolean
  schedule?: ServiceSchedule
}

export interface ContactTarget {
  customer: CustomerRef
  vehicle?: VehicleRef | null
  dueDate?: string | null
  /** When set, the follow-up panel opens after contacting, so the result gets recorded. */
  followUp?: FollowUpTarget | null
}

export interface Actions {
  openFollowUp: (target: FollowUpTarget, channel?: Channel) => void
  call: (target: ContactTarget) => void
  whatsapp: (target: ContactTarget) => void
  openJobCard: (id: number) => void
  newJobCard: (vehicle?: VehicleSearchResult | null) => void
}

export const ActionsContext = createContext<Actions | null>(null)

export function useActions(): Actions {
  const ctx = useContext(ActionsContext)
  if (!ctx) throw new Error('useActions must be used inside <ActionsProvider>')
  return ctx
}
