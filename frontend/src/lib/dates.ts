import { addDays, addMonths, differenceInCalendarDays, format } from 'date-fns'

/** All business dates travel as ISO `YYYY-MM-DD` strings (Django DateField). */
export type ISODate = string

export function toISODate(date: Date): ISODate {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Parse `YYYY-MM-DD` as a local calendar date (no timezone shift). */
export function parseISODate(value: ISODate): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1)
}

export function todayISO(): ISODate {
  return toISODate(new Date())
}

export function addDaysISO(value: ISODate, days: number): ISODate {
  return toISODate(addDays(parseISODate(value), days))
}

export function addMonthsISO(value: ISODate, months: number): ISODate {
  return toISODate(addMonths(parseISODate(value), months))
}

/** Calendar days from `b` to `a` (positive when `a` is later). */
export function diffDays(a: ISODate, b: ISODate): number {
  return differenceInCalendarDays(parseISODate(a), parseISODate(b))
}

/** Local calendar date of an ISO datetime (Django DateTimeField). */
export function dateOf(datetime: string): ISODate {
  return toISODate(new Date(datetime))
}

export function monthKey(date: Date | ISODate): string {
  const d = typeof date === 'string' ? parseISODate(date) : date
  return format(d, 'yyyy-MM')
}

export function monthRange(month: string): { start: ISODate; end: ISODate } {
  const [y, m] = month.split('-').map(Number)
  const start = new Date(y ?? 1970, (m ?? 1) - 1, 1)
  const end = new Date(y ?? 1970, m ?? 1, 0)
  return { start: toISODate(start), end: toISODate(end) }
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  return format(new Date(y ?? 1970, (m ?? 1) - 1 + delta, 1), 'yyyy-MM')
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = parseISODate(value)
  return toISODate(d) === value
}
