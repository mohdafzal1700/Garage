import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CarFront,
  CircleCheck,
  CircleDot,
  CircleSlash,
  CircleX,
  ClockExclamationPoint,
  Footprints,
  Phone,
  PhoneForwarded,
  PhoneMissed,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { Tone } from './tones'
import type { Channel, CycleStatus, FollowUpResult, JobStatus, ServiceType, TodayBucket } from './api/types'

interface Meta {
  label: string
  tone: Tone
  icon: LucideIcon
}

export const RESULT_META: Record<FollowUpResult, Meta & { hint: string }> = {
  booked: { label: 'Booked', hint: 'Visit date fixed', tone: 'emerald', icon: CalendarCheck },
  call_later: { label: 'Call later', hint: 'Asked to call back', tone: 'amber', icon: PhoneForwarded },
  no_answer: { label: 'No answer', hint: "Didn't pick up", tone: 'orange', icon: PhoneMissed },
  not_due_yet: { label: 'Not due yet', hint: 'Move the due date', tone: 'blue', icon: CalendarClock },
  went_elsewhere: { label: 'Went elsewhere', hint: 'Close this follow-up', tone: 'neutral', icon: CircleSlash },
}

export const RESULT_ORDER: FollowUpResult[] = ['booked', 'call_later', 'no_answer', 'not_due_yet', 'went_elsewhere']

export const BUCKET_META: Record<TodayBucket, Meta & { title: string; empty: string }> = {
  overdue: {
    label: 'Overdue',
    title: 'Overdue',
    empty: 'Nobody is overdue. Nice work.',
    tone: 'rose',
    icon: ClockExclamationPoint,
  },
  callback: {
    label: 'Callbacks',
    title: 'Callbacks due',
    empty: 'No callbacks promised for today.',
    tone: 'amber',
    icon: PhoneForwarded,
  },
  arriving: {
    label: 'Arriving',
    title: 'Arriving today',
    empty: 'No bookings for today yet.',
    tone: 'violet',
    icon: CarFront,
  },
  upcoming: {
    label: 'Due soon',
    title: 'Due in the next days',
    empty: 'Nothing due in the coming days.',
    tone: 'blue',
    icon: CalendarDays,
  },
}

export const JOB_STATUS_META: Record<JobStatus, Meta> = {
  open: { label: 'Open', tone: 'blue', icon: CircleDot },
  in_progress: { label: 'In progress', tone: 'amber', icon: Wrench },
  completed: { label: 'Completed', tone: 'emerald', icon: CircleCheck },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: CircleX },
}

export const SERVICE_TYPE_META: Record<ServiceType, { label: string; hint: string }> = {
  periodic: { label: 'Periodic service', hint: 'Resets the schedule and sets the next due date' },
  repair: { label: 'Repair only', hint: 'Does not change the service schedule' },
}

export const CYCLE_STATUS_META: Record<CycleStatus, Meta> = {
  open: { label: 'Follow-up open', tone: 'blue', icon: CircleDot },
  booked: { label: 'Booked', tone: 'violet', icon: CalendarCheck },
  in_service: { label: 'In workshop', tone: 'amber', icon: Wrench },
  closed: { label: 'Closed', tone: 'neutral', icon: CircleCheck },
}

export const CHANNEL_META: Record<Channel, { label: string; icon: LucideIcon }> = {
  call: { label: 'Call', icon: Phone },
  whatsapp: { label: 'WhatsApp', icon: Phone },
  in_person: { label: 'In person', icon: Footprints },
}

export const ELSEWHERE_REASONS = [
  'Another garage',
  'Authorised service centre',
  'Sold the vehicle',
  'Moved away',
  'Other',
]
