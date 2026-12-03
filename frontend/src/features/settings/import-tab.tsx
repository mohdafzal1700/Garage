import { CircleCheck, CircleX, Copy, Download, FileSpreadsheet, FlaskConical, Upload } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import { IS_DEMO, errorMessage } from '@/lib/api/client'
import { api } from '@/lib/api/endpoints'
import type { ImportPreview, ImportResult, ImportRow } from '@/lib/api/types'
import { saveBlob } from '@/lib/download'
import { formatPhone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useImportCommit, useImportPreview } from '@/queries/admin'

type RowFilter = 'all' | ImportRow['status']

const STEPS = ['Upload', 'Check', 'Import'] as const

export function ImportTab() {
  const preview = useImportPreview()
  const commit = useImportCommit()
  const [data, setData] = useState<ImportPreview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [dragging, setDragging] = useState(false)
  const [filter, setFilter] = useState<RowFilter>('all')
  const input = useRef<HTMLInputElement>(null)
  const step = result ? 2 : data ? 1 : 0

  const upload = (file: File) =>
    preview.mutate(file, {
      onSuccess: (p) => {
        setData(p)
        setFilter(p.errors || p.duplicates ? 'all' : 'ok')
      },
      onError: (err) => toast.error(errorMessage(err)),
    })

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) upload(file)
  }

  const downloadTemplate = async () => {
    try {
      saveBlob(await api.imports.template(), 'customer-import-template.csv')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const trySample = async () => {
    try {
      const blob = await api.demo.sampleImport()
      upload(new File([blob], 'sample-customers.csv', { type: 'text/csv' }))
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const reset = () => {
    setData(null)
    setResult(null)
    if (input.current) input.current.value = ''
  }

  const rows = data?.rows.filter((r) => filter === 'all' || r.status === filter) ?? []

  return (
    <Card>
      <CardHeader title="Import customers" description="Bring your old records from Excel. Old, already-due vehicles land on Today straight away." />
      <CardContent className="space-y-6">
        <ol className="flex items-center gap-2">
          {STEPS.map((label, i) => (
            <li key={label} className="flex flex-1 items-center gap-2">
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
                  i < step && 'bg-emerald-500 text-white',
                  i === step && 'bg-primary text-primary-foreground shadow-glow',
                  i > step && 'bg-muted text-subtle',
                )}
              >
                {i < step ? <CircleCheck className="size-4" /> : i + 1}
              </span>
              <span className={cn('text-sm font-medium', i > step && 'text-subtle')}>{label}</span>
              {i < STEPS.length - 1 && <span className={cn('h-px flex-1', i < step ? 'bg-emerald-500' : 'bg-border')} />}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                'flex flex-col items-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors',
                dragging ? 'border-primary bg-primary-soft/50' : 'border-border-strong/70 bg-surface-2',
              )}
            >
              <span className="grid size-14 place-items-center rounded-2xl bg-surface text-primary shadow-card">
                <FileSpreadsheet className="size-6" />
              </span>
              <p className="mt-4 font-semibold">Drop your CSV file here</p>
              <p className="mt-1 text-sm text-muted-foreground">
                In Excel use <i>File → Save as → CSV</i>. Up to 2,000 rows.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button onClick={() => input.current?.click()} loading={preview.isPending}>
                  <Upload /> Choose file
                </Button>
                {IS_DEMO && (
                  <Button variant="secondary" onClick={trySample} disabled={preview.isPending}>
                    <FlaskConical /> Try a sample file
                  </Button>
                )}
              </div>
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Columns: name, phone, vehicle_number, make, model, last_service_date, interval_months, last_km
              </span>
              <Button variant="ghost" size="sm" onClick={downloadTemplate}>
                <Download /> Template
              </Button>
            </div>
          </>
        )}

        {step === 1 && data && (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Summary label="Ready" value={data.ok} tone="text-emerald-600" />
              <Summary label="Duplicates" value={data.duplicates} tone="text-amber-600" />
              <Summary label="Errors" value={data.errors} tone="text-rose-600" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented
                size="sm"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All', count: data.total },
                  { value: 'ok', label: 'Ready', count: data.ok },
                  { value: 'duplicate', label: 'Duplicates', count: data.duplicates },
                  { value: 'error', label: 'Errors', count: data.errors },
                ]}
              />
              <span className="text-xs text-muted-foreground">{data.file_name}</span>
            </div>
            <div className="max-h-[26.25rem] overflow-auto rounded-2xl border border-border scrollbar-thin">
              <table className="w-full min-w-[37.5rem] table-fixed text-sm">
                <colgroup>
                  <col className="w-12" />
                  <col />
                  <col />
                  <col className="w-28" />
                  <col className="w-44" />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-surface-2 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium">Row</th>
                    <th className="px-3 py-2.5 text-left font-medium">Customer</th>
                    <th className="px-3 py-2.5 text-left font-medium">Vehicle</th>
                    <th className="px-3 py-2.5 text-left font-medium">Last service</th>
                    <th className="px-3 py-2.5 text-left font-medium">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.row_number} className={cn(r.status === 'error' && 'bg-rose-50/60 dark:bg-rose-500/5')}>
                      <td className="px-3 py-2.5 tabular-nums text-subtle">{r.row_number}</td>
                      <td className="px-3 py-2.5">
                        <Cell value={r.data.name} error={r.errors.name} />
                        <Cell value={r.errors.phone ? r.data.phone : formatPhone(r.data.phone)} error={r.errors.phone} muted />
                      </td>
                      <td className="px-3 py-2.5">
                        <Cell value={r.data.registration_number} error={r.errors.registration_number} mono />
                        <Cell value={[r.data.make, r.data.model].filter(Boolean).join(' ')} muted />
                      </td>
                      <td className="px-3 py-2.5">
                        <Cell value={r.data.last_service_date} error={r.errors.last_service_date ?? r.errors.interval_months ?? r.errors.last_km} />
                      </td>
                      <td className="px-3 py-2.5">
                        {r.status === 'ok' && <Badge tone="emerald">Ready</Badge>}
                        {r.status === 'duplicate' && <Badge tone="amber">Skip: duplicate</Badge>}
                        {r.status === 'error' && <Badge tone="rose">Fix in file</Badge>}
                        {r.warnings.map((w) => (
                          <p key={w} className="mt-1 text-xs text-muted-foreground">
                            {w}
                          </p>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="ghost" onClick={reset}>
                Choose another file
              </Button>
              <Button
                disabled={data.ok === 0}
                loading={commit.isPending}
                onClick={() =>
                  commit.mutate(data.id, {
                    onSuccess: (r) => {
                      setResult(r)
                      toast.success(`${r.created_vehicles} vehicles imported`)
                    },
                    onError: (err) => toast.error(errorMessage(err)),
                  })
                }
              >
                Import {data.ok} ready row{data.ok === 1 ? '' : 's'}
              </Button>
            </div>
          </>
        )}

        {step === 2 && result && (
          <div className="flex flex-col items-center py-6 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15">
              <CircleCheck className="size-7" />
            </span>
            <p className="mt-4 text-lg font-semibold">Import finished</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {result.created_customers} new customers · {result.created_vehicles} vehicles · {result.merged} added to existing
              customers · {result.skipped} skipped
            </p>
            <div className="mt-6 flex gap-2">
              <Button variant="secondary" onClick={reset}>
                <Copy /> Import another
              </Button>
              <Button asChild>
                <Link to="/today">See who is due</Link>
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function Summary({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-2xl font-semibold', tone)}>{value}</p>
    </div>
  )
}

function Cell({ value, error, muted, mono }: { value: string; error?: string; muted?: boolean; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className={cn('truncate', muted && 'text-xs text-muted-foreground', mono && 'font-mono text-[0.8125rem]')}>
        {value || <span className="text-subtle">—</span>}
      </div>
      {error && (
        <span className="mt-0.5 flex items-start gap-1 font-sans text-xs font-medium text-rose-600 dark:text-rose-400">
          <CircleX className="mt-px size-3 shrink-0" /> {error}
        </span>
      )}
    </div>
  )
}
