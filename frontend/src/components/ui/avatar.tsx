import { avatarTone, cn, initials } from '@/lib/utils'

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-11 text-[0.9375rem]',
  xl: 'size-16 text-xl',
}

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string
  size?: keyof typeof SIZES
  className?: string
}) {
  return (
    <span
      className={cn(
        'grid shrink-0 select-none place-items-center rounded-full font-semibold tracking-tight',
        SIZES[size],
        avatarTone(name),
        className,
      )}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}
