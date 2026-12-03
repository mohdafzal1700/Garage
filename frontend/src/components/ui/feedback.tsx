import { CircleExclamationPoint, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { errorMessage } from '@/lib/api/client'
import { cn } from '@/lib/utils'
import { Button } from './button'

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong/70 bg-surface/50 px-6 text-center',
        compact ? 'py-8' : 'py-14',
        className,
      )}
    >
      <div className="relative mb-4">
        <div className="absolute inset-0 scale-150 rounded-full bg-primary/10 blur-xl" aria-hidden />
        <div className="relative grid size-12 place-items-center rounded-2xl border border-border bg-surface text-primary shadow-card [&_svg]:size-5.5">
          {icon}
        </div>
      </div>
      <h3 className="text-[0.9375rem] font-semibold tracking-tight">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-2xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center dark:border-rose-500/20 dark:bg-rose-500/5',
        className,
      )}
      role="alert"
    >
      <CircleExclamationPoint className="mb-3 size-6 text-rose-600 dark:text-rose-400" />
      <p className="text-sm font-medium">Couldn't load this</p>
      <p className="mt-1 text-sm text-muted-foreground">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          <RotateCw /> Try again
        </Button>
      )}
    </div>
  )
}

export function ProgressRing({
  value,
  size = 56,
  stroke = 6,
  children,
  className,
  trackClassName = 'stroke-primary/12',
  barClassName = 'stroke-primary',
}: {
  value: number
  size?: number
  stroke?: number
  children?: ReactNode
  className?: string
  trackClassName?: string
  barClassName?: string
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(1, value))
  // Sized in rem (size is given in px at 100%) so the ring follows the 90% desktop scale.
  const dim = `${size / 16}rem`
  return (
    <div className={cn('relative grid shrink-0 place-items-center', className)} style={{ width: dim, height: dim }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={trackClassName} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          className={cn('transition-[stroke-dashoffset] duration-700 ease-out', barClassName)}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  )
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border bg-surface-2 px-1 font-sans text-[0.625rem] font-medium text-muted-foreground',
        className,
      )}
    >
      {children}
    </kbd>
  )
}
