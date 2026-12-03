import type { ComponentProps } from 'react'
import { TONE_BADGE, TONE_DOT, type Tone } from '@/lib/tones'
import { cn } from '@/lib/utils'

export type { Tone }

interface BadgeProps extends ComponentProps<'span'> {
  tone?: Tone
  dot?: boolean
}

export function Badge({ tone = 'neutral', dot = false, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset [&_svg]:size-3.5',
        TONE_BADGE[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className={cn('size-1.5 rounded-full', TONE_DOT[tone])} aria-hidden />}
      {children}
    </span>
  )
}
