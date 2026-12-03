import { Check, Type } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/menu'
import { FONT_STYLES, setFontStyle, useFontStyle } from '@/lib/font-style'

/** Text style switcher: the choice applies to every piece of text in the app. */
export function FontPicker() {
  const active = useFontStyle()
  const activeLabel = FONT_STYLES.find((f) => f.id === active)?.label
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-muted-foreground shadow-card transition-colors hover:border-border-strong hover:text-foreground"
          aria-label="Text style"
        >
          <Type className="size-4" />
          <span className="hidden sm:inline">{activeLabel}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <p className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-subtle">
          Text style
        </p>
        {FONT_STYLES.map((f) => (
          <DropdownMenuItem key={f.id} onSelect={() => setFontStyle(f.id)}>
            <span style={{ fontFamily: f.stack }} className="flex-1">
              {f.label}
            </span>
            {active === f.id && <Check className="text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
