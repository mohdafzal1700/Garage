import { format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns'
import { diffDays, parseISODate, todayISO, type ISODate } from './dates'
import { toNumber } from './utils'

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrCompact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const num = new Intl.NumberFormat('en-IN')

/** DRF serialises DecimalField as a string ("3000.00"); accept both. */
export function formatINR(value: string | number | null | undefined) {
  return inr.format(toNumber(value))
}

export function formatINRCompact(value: string | number | null | undefined) {
  const n = toNumber(value)
  return n >= 100000 ? inrCompact.format(n) : inr.format(n)
}

export function formatNumber(value: number) {
  return num.format(value)
}

export function formatKm(km: number | null | undefined) {
  if (km === null || km === undefined) return '—'
  return `${num.format(km)} km`
}

/** 28 Nov 2026 */
export function formatDate(value: ISODate | null | undefined, pattern = 'd MMM yyyy') {
  if (!value) return '—'
  return format(parseISODate(value), pattern)
}

/** Sat, 28 Nov — or 28 Oct 2025 when the year differs from this year. */
export function formatDay(value: ISODate | null | undefined) {
  if (!value) return '—'
  const sameYear = parseISODate(value).getFullYear() === new Date().getFullYear()
  return formatDate(value, sameYear ? 'EEE, d MMM' : 'd MMM yyyy')
}

/** Compact relative time for dense cards: "10 min ago", "today", "yesterday", "Wed", "26 Nov". */
export function formatAgo(datetime: string) {
  const date = new Date(datetime)
  const diffMs = Date.now() - date.getTime()
  if (diffMs >= 0 && diffMs < 60 * 60_000) return `${Math.max(1, Math.round(diffMs / 60_000))} min ago`
  if (isToday(date)) return format(date, 'h:mm a')
  if (isYesterday(date)) return 'yesterday'
  if (diffMs > 0 && diffMs < 6 * 86_400_000) return format(date, 'EEEE')
  return format(date, 'd MMM')
}

/** "Today", "Tomorrow", "Yesterday", or "Mon, 30 Nov" */
export function formatRelativeDay(value: ISODate | null | undefined, today: ISODate = todayISO()) {
  if (!value) return '—'
  const d = diffDays(value, today)
  if (d === 0) return 'Today'
  if (d === 1) return 'Tomorrow'
  if (d === -1) return 'Yesterday'
  return formatDay(value)
}

/** "Due today", "Due in 5 days", "12 days overdue" */
export function formatDue(due: ISODate | null | undefined, today: ISODate = todayISO()) {
  if (!due) return 'No due date'
  const d = diffDays(due, today)
  if (d === 0) return 'Due today'
  if (d === 1) return 'Due tomorrow'
  if (d > 1 && d < 45) return `Due in ${d} days`
  if (d >= 45) return `Due ${formatDate(due, 'd MMM yyyy')}`
  if (d === -1) return '1 day overdue'
  return `${Math.abs(d)} days overdue`
}

export function formatTime(datetime: string) {
  return format(new Date(datetime), 'h:mm a')
}

/** "just now", "12 min ago", "Yesterday, 4:10 PM", "14 Nov" */
export function formatWhen(datetime: string | null | undefined) {
  if (!datetime) return '—'
  const date = new Date(datetime)
  const diffMs = Date.now() - date.getTime()
  if (diffMs >= 0 && diffMs < 60_000) return 'just now'
  if (isToday(date)) {
    if (diffMs >= 0 && diffMs < 3 * 3600_000) return `${formatDistanceToNowStrict(date)} ago`
    return `Today, ${format(date, 'h:mm a')}`
  }
  if (isYesterday(date)) return `Yesterday, ${format(date, 'h:mm a')}`
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return format(date, sameYear ? 'd MMM, h:mm a' : 'd MMM yyyy')
}

export function formatMonth(month: string) {
  const [y, m] = month.split('-').map(Number)
  return format(new Date(y ?? 1970, (m ?? 1) - 1, 1), 'MMMM yyyy')
}

/* ------------------------------------------------------------------ phone */

/** Stores Indian mobiles as 10 digits; accepts +91 / 0 prefixes and spaces. */
export function normalizePhone(input: string): string {
  let digits = input.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return digits
}

export function isValidPhone(input: string) {
  return /^[6-9]\d{9}$/.test(normalizePhone(input))
}

/** +91 98470 12345 */
export function formatPhone(phone: string) {
  const p = normalizePhone(phone)
  if (p.length !== 10) return phone
  return `+91 ${p.slice(0, 5)} ${p.slice(5)}`
}

export function telHref(phone: string) {
  return `tel:+91${normalizePhone(phone)}`
}

export function whatsappHref(phone: string, text: string) {
  return `https://wa.me/91${normalizePhone(phone)}?text=${encodeURIComponent(text)}`
}
