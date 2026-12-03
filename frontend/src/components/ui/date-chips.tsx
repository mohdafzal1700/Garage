import { CalendarDays } from 'lucide-react'
import { addDaysISO, addMonthsISO, todayISO } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface DateOption {
  label: string
  days?: number
  months?: number
}

function resolveDateOption(option: DateOption, base = todayISO()) {
  if (option.months) return addMonthsISO(base, option.months)
  return addDaysISO(base, option.days ?? 0)
}

interface DateChipsProps {
  id?: string
  value: string | null
  onChange: (value: string) => void
  options: DateOption[]
  min?: string
  invalid?: boolean
}

/** Quick picks ("Tomorrow", "Next week") plus a native date input for anything else. */
export function DateChips({ id, value, onChange, options, min, invalid }: DateChipsProps) {
  const resolved = options.map((o) => ({ ...o, date: resolveDateOption(o) }))
  const custom = !!value && !resolved.some((o) => o.date === value)
  const chip =
    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[0.8125rem] font-medium transition-[background-color,border-color,color,box-shadow]'
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {resolved.map((o) => {
        const active = value === o.date
        return (
          <button
            key={o.label}
            type="button"
            onClick={() => onChange(o.date)}
            aria-pressed={active}
            title={formatDay(o.date)}
            className={cn(
              chip,
              active
                ? 'border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/30'
                : 'border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-2',
            )}
          >
            {o.label}
          </button>
        )
      })}
      <label
        className={cn(
          chip,
          'relative cursor-pointer',
          custom
            ? 'border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/30'
            : 'border-dashed border-border-strong text-muted-foreground hover:bg-surface-2',
          invalid && !custom && 'border-destructive text-destructive',
        )}
      >
        <CalendarDays className="size-3.5" />
        {custom && value ? formatDay(value) : 'Pick date'}
        <input
          id={id}
          type="date"
          min={min}
          value={value ?? ''}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Pick a date"
        />
      </label>
    </div>
  )
}
