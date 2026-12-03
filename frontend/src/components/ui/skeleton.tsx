import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('relative overflow-hidden rounded-lg bg-muted', className)} aria-hidden {...props}>
      <div className="absolute inset-0 animate-shimmer bg-linear-to-r from-transparent via-white/50 to-transparent dark:via-white/5" />
    </div>
  )
}

export function CardListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="glass-card rounded-2xl border p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="mt-4 flex gap-2">
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-9 w-10 rounded-xl" />
            <Skeleton className="ml-auto h-9 w-28 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  )
}
