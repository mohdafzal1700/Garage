import { X } from 'lucide-react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const Sheet = SheetPrimitive.Root
export const SheetClose = SheetPrimitive.Close

/**
 * Bottom sheet on phones (thumb-reachable), right-hand panel from `sm` up.
 */
export function SheetContent({ className, children, ...props }: ComponentProps<typeof SheetPrimitive.Content>) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 glass-overlay data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <SheetPrimitive.Content
        className={cn(
          'fixed z-50 flex flex-col glass-pop shadow-pop outline-none duration-300 ease-out',
          'inset-x-0 bottom-0 max-h-[94dvh] rounded-t-[1.75rem] border-t border-white/70',
          'max-sm:data-[state=open]:animate-in max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:animate-out max-sm:data-[state=closed]:slide-out-to-bottom',
          'sm:inset-y-2 sm:left-auto sm:right-2 sm:max-h-none sm:w-[28.75rem] sm:rounded-3xl sm:border',
          'sm:data-[state=open]:animate-in sm:data-[state=open]:slide-in-from-right-8 sm:data-[state=open]:fade-in-0 sm:data-[state=closed]:animate-out sm:data-[state=closed]:slide-out-to-right-8 sm:data-[state=closed]:fade-out-0',
          className,
        )}
        {...props}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border-strong sm:hidden" aria-hidden />
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  )
}

export function SheetHeader({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('relative shrink-0 border-b border-border px-5 pb-4 pt-3 sm:pt-5', className)}>
      <div className="pr-10">
        <SheetPrimitive.Title className="text-lg font-semibold tracking-tight">{title}</SheetPrimitive.Title>
        {description ? (
          <SheetPrimitive.Description className="mt-0.5 text-sm text-muted-foreground">{description}</SheetPrimitive.Description>
        ) : (
          <SheetPrimitive.Description className="sr-only">{title}</SheetPrimitive.Description>
        )}
      </div>
      {children}
      <SheetPrimitive.Close className="absolute right-3 top-2 grid size-9 place-items-center rounded-full text-subtle transition-colors hover:bg-muted hover:text-foreground sm:top-4">
        <X className="size-4.5" />
        <span className="sr-only">Close</span>
      </SheetPrimitive.Close>
    </div>
  )
}

export function SheetBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 scrollbar-thin', className)} {...props} />
}

export function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 border-t border-border bg-white/40 px-5 pt-3 backdrop-blur-xl pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:rounded-b-3xl',
        className,
      )}
      {...props}
    />
  )
}
