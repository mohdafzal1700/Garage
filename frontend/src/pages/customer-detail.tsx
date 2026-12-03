import { ArrowLeft, Ban, Download, Ellipsis, Plus, ShieldCheck, SquarePen, Trash } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { ErrorState } from '@/components/ui/feedback'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ContactButtons } from '@/features/actions/contact-buttons'
import { HistoryTimeline } from '@/features/customers/history-timeline'
import { CustomerWhatsApp } from '@/features/whatsapp/customer-whatsapp'
import { VehicleCard } from '@/features/customers/vehicle-card'
import { AddVehicleDialog, EditCustomerDialog } from '@/features/customers/vehicle-dialogs'
import { api } from '@/lib/api/endpoints'
import { errorMessage } from '@/lib/api/client'
import { todayISO } from '@/lib/dates'
import { saveBlob } from '@/lib/download'
import { formatDate, formatPhone } from '@/lib/format'
import { useIsOwner } from '@/queries/auth'
import { useCustomer, useDeleteCustomer, useUpdateCustomer } from '@/queries/operations'

export default function CustomerDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const customer = useCustomer(id)
  const update = useUpdateCustomer(id)
  const remove = useDeleteCustomer()
  const isOwner = useIsOwner()
  const [editOpen, setEditOpen] = useState(false)
  const [dncOpen, setDncOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const addVehicleOpen = params.get('addVehicle') === '1'
  const setAddVehicleOpen = (open: boolean) => {
    const next = new URLSearchParams(params)
    if (open) next.set('addVehicle', '1')
    else next.delete('addVehicle')
    setParams(next, { replace: true })
  }

  if (customer.isError) {
    return (
      <div className="mx-auto max-w-lg pt-10">
        <ErrorState error={customer.error} onRetry={() => customer.refetch()} />
      </div>
    )
  }
  if (customer.isPending) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-40 rounded-3xl" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    )
  }

  const c = customer.data
  const exportData = async () => {
    try {
      saveBlob(await api.customers.exportOne(c.id), `customer-${c.id}.json`)
      toast.success('Customer data exported')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div>
      <Link to="/customers" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Customers
      </Link>

      <Card className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(48rem_14rem_at_0%_0%,color-mix(in_oklab,var(--primary)_12%,transparent),transparent_70%)]"
          aria-hidden
        />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <Avatar name={c.name} size="xl" className="ring-4 ring-white/80" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{c.name}</h1>
              {c.do_not_contact && (
                <Badge tone="rose">
                  <Ban /> Do not contact
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              {formatPhone(c.phone)} · {c.vehicles.length} vehicle{c.vehicles.length === 1 ? '' : 's'} · customer since{' '}
              {formatDate(c.created_at.slice(0, 10), 'MMM yyyy')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ContactButtons target={{ customer: c, vehicle: c.vehicles[0], dueDate: c.vehicles[0]?.current_cycle?.due_date }} />
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              <SquarePen /> Edit
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon-sm" aria-label="More">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={exportData}>
                  <Download /> Export customer data
                </DropdownMenuItem>
                {isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive onSelect={() => setDeleteOpen(true)}>
                      <Trash /> Delete customer
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="min-w-0 space-y-6">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[0.9375rem] font-semibold tracking-tight">Vehicles</h2>
              <Button variant="ghost" size="sm" onClick={() => setAddVehicleOpen(true)}>
                <Plus /> Add vehicle
              </Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {c.vehicles.map((v) => (
                <VehicleCard key={v.id} vehicle={v} customer={c} />
              ))}
              {c.vehicles.length === 0 && (
                <button
                  type="button"
                  onClick={() => setAddVehicleOpen(true)}
                  className="grid min-h-40 place-items-center rounded-2xl border border-dashed border-border-strong text-sm text-muted-foreground hover:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <Plus className="size-4" /> Add the first vehicle
                  </span>
                </button>
              )}
            </div>
          </section>

          <CustomerWhatsApp customerId={c.id} />

          <section>
            <h2 className="mb-4 text-[0.9375rem] font-semibold tracking-tight">History</h2>
            <HistoryTimeline customerId={c.id} multipleVehicles={c.vehicles.length > 1} />
          </section>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader
              title="Do not contact"
              description="Blocks call and WhatsApp and removes this customer from every follow-up list."
              action={<Switch checked={c.do_not_contact} onCheckedChange={() => setDncOpen(true)} aria-label="Do not contact" />}
            />
            <CardContent>
              <div className="flex gap-2.5 rounded-xl bg-surface-2 p-3 text-sm">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">Contact permission</p>
                  <p className="mt-0.5">{c.contact_permission_note || 'Not recorded yet'}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>

      <EditCustomerDialog customer={c} open={editOpen} onOpenChange={setEditOpen} />
      <AddVehicleDialog customer={c} open={addVehicleOpen} onOpenChange={setAddVehicleOpen} />
      <ConfirmDialog
        open={dncOpen}
        onOpenChange={setDncOpen}
        destructive={!c.do_not_contact}
        title={c.do_not_contact ? 'Allow contact again?' : 'Mark as do not contact?'}
        description={
          c.do_not_contact
            ? 'Call and WhatsApp will work again and due services will return to the Today list.'
            : 'Call and WhatsApp buttons will be blocked and the customer leaves all follow-up lists. Job cards still work.'
        }
        confirmLabel={c.do_not_contact ? 'Allow contact' : 'Do not contact'}
        onConfirm={() =>
          update.mutateAsync(
            {
              do_not_contact: !c.do_not_contact,
              contact_permission_note: c.do_not_contact
                ? `Contact allowed again on ${formatDate(todayISO())}`
                : `Asked not to be contacted on ${formatDate(todayISO())}`,
            },
            {
              onSuccess: () => toast.success(c.do_not_contact ? 'Contact allowed again' : `${c.name} won't be contacted`),
              onError: (err) => toast.error(errorMessage(err)),
            },
          )
        }
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        destructive
        title={`Delete ${c.name}?`}
        description="Deletes the customer, their vehicles, follow-ups and job cards. Use this for data deletion requests. This can't be undone."
        confirmLabel="Delete permanently"
        onConfirm={() =>
          remove.mutateAsync(c.id, {
            onSuccess: () => {
              toast.success('Customer deleted')
              navigate('/customers', { replace: true })
            },
            onError: (err) => toast.error(errorMessage(err)),
          })
        }
      />
    </div>
  )
}
