import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { GarageType } from '@/lib/api/types'
import { CAR_MODELS, TWO_WHEELER_MODELS } from '@/lib/vehicle'

/** Native datalists: fast autocomplete that works well on phone keyboards. */
export function MakeModelLists({ make, type, makeListId, modelListId }: { make: string; type: GarageType; makeListId: string; modelListId: string }) {
  const catalogue = type === 'two_wheeler' ? TWO_WHEELER_MODELS : CAR_MODELS
  const models = catalogue[make.trim()] ?? []
  return (
    <>
      <datalist id={makeListId}>
        {Object.keys(catalogue).map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <datalist id={modelListId}>
        {models.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
    </>
  )
}

export function IntervalStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex h-11 items-center rounded-xl border border-input bg-surface">
      <Button variant="ghost" size="icon" className="h-full rounded-r-none" onClick={() => onChange(Math.max(1, value - 1))} aria-label="Fewer months">
        <Minus />
      </Button>
      <span className="flex-1 text-center text-sm font-semibold tabular-nums">
        {value} <span className="font-normal text-muted-foreground">months</span>
      </span>
      <Button variant="ghost" size="icon" className="h-full rounded-l-none" onClick={() => onChange(Math.min(24, value + 1))} aria-label="More months">
        <Plus />
      </Button>
    </div>
  )
}
