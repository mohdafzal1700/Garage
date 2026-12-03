import { useId } from 'react'
import type { Tone } from '@/lib/tones'
import { formatReg } from '@/lib/vehicle'
import { cn } from '@/lib/utils'

export const APP_NAME = 'Garage Follow-up'

export function LogoMark({ className }: { className?: string }) {
  // Unique per instance: a shared id breaks when the first copy sits in a hidden (display:none) sidebar.
  const gradientId = `logo-${useId().replace(/:/g, '')}`
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gradientId})`} />
      <g
        transform="translate(5.5 5.5) scale(0.875)"
        fill="none"
        stroke="#fff"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
        <path d="M21 3v5h-5" />
        <path d="m8.5 12 2.5 2.5 4.5-5" />
      </g>
    </svg>
  )
}

export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={cn('size-4', className)} aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  )
}

/** Optional status colouring for a plate: red when overdue, amber for callbacks and so on. */
const PLATE_TONE: Partial<Record<Tone, string>> = {
  rose: 'bg-rose-100! text-rose-800! border-rose-600!',
  orange: 'bg-orange-100! text-orange-800! border-orange-600!',
  amber: 'bg-amber-100! text-amber-900! border-amber-600!',
  violet: 'bg-violet-100! text-violet-800! border-violet-600!',
  blue: 'bg-sky-100! text-sky-900! border-sky-600!',
  emerald: 'bg-emerald-100! text-emerald-800! border-emerald-600!',
}

/** Registration number styled like an Indian HSRP number plate. */
export function Plate({
  value,
  size = 'sm',
  tone,
  className,
}: {
  value: string
  size?: 'xs' | 'sm' | 'md'
  tone?: Tone
  className?: string
}) {
  return (
    <span
      className={cn(
        'plate inline-flex items-stretch overflow-hidden',
        size === 'xs' && 'h-5 text-[0.625rem]',
        size === 'sm' && 'h-6 text-[0.6875rem]',
        size === 'md' && 'h-8 text-sm',
        tone && PLATE_TONE[tone],
        className,
      )}
      aria-label={`Vehicle number ${formatReg(value)}`}
    >
      <span className={cn('flex items-center', size === 'md' ? 'px-2.5' : 'px-2')}>{formatReg(value)}</span>
    </span>
  )
}
