import { Gauge, Link2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Plate } from '@/components/ui/brand'
import { useActions } from '@/features/actions/context'
import type { JobCard } from '@/lib/api/types'
import { formatDay, formatINR, formatKm } from '@/lib/format'
import { JOB_STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { vehicleLabel } from '@/lib/vehicle'

export function JobCardItem({ job, showStatus = false }: { job: JobCard; showStatus?: boolean }) {
  const actions = useActions()
  const status = JOB_STATUS_META[job.status]
  return (
    <button
      type="button"
      onClick={() => actions.openJobCard(job.id)}
      className={cn(
        'group w-full glass-card rounded-2xl border p-4 text-left transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:shadow-pop',
        job.status === 'cancelled' && 'opacity-70',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="text-[0.8125rem] font-semibold tabular-nums text-muted-foreground">{job.number}</span>
        <Badge tone={job.service_type === 'periodic' ? 'primary' : 'neutral'}>
          {job.service_type === 'periodic' ? 'Service' : 'Repair'}
        </Badge>
        {job.cycle && (
          <span className="text-violet-600 dark:text-violet-300" title="Linked to a follow-up">
            <Link2 className="size-3.5" />
          </span>
        )}
        {showStatus && (
          <Badge tone={status.tone} className="ml-auto">
            {status.label}
          </Badge>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Plate value={job.vehicle.registration_number} />
        <span className="truncate text-[0.8125rem] text-muted-foreground">{vehicleLabel(job.vehicle)}</span>
      </div>
      <p className="mt-2 truncate text-sm font-medium">{job.customer.name}</p>
      <p className="mt-0.5 line-clamp-2 text-[0.8125rem] text-muted-foreground">{job.work_done || job.complaint}</p>
      <div className="mt-3 flex items-center gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
        <span>{formatDay(job.date)}</span>
        {job.km !== null && (
          <span className="flex items-center gap-1">
            <Gauge className="size-3.5" /> {formatKm(job.km)}
          </span>
        )}
        <span className={cn('ml-auto font-semibold tabular-nums', job.status === 'completed' ? 'text-foreground' : 'text-subtle')}>
          {job.amount ? formatINR(job.amount) : job.status === 'completed' ? '—' : 'No estimate'}
        </span>
      </div>
    </button>
  )
}
