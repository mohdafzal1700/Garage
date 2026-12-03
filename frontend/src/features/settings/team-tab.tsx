import { UserRoundPlus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { ErrorState } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { Role } from '@/lib/api/types'
import { formatWhen } from '@/lib/format'
import { useMe } from '@/queries/auth'
import { useCreateStaff, useStaff, useUpdateStaff } from '@/queries/admin'

export function TeamTab() {
  const staff = useStaff()
  const update = useUpdateStaff()
  const me = useMe().data
  const [addOpen, setAddOpen] = useState(false)

  return (
    <Card>
      <CardHeader
        title="Team"
        description="Owners see everything. Staff use Today, Customers and Job cards."
        action={
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <UserRoundPlus /> Add staff
          </Button>
        }
      />
      <CardContent>
        {staff.isError ? (
          <ErrorState error={staff.error} onRetry={() => staff.refetch()} />
        ) : staff.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {staff.data.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3.5">
                <Avatar name={m.full_name} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {m.full_name}
                    <Badge tone={m.role === 'owner' ? 'primary' : 'neutral'}>{m.role === 'owner' ? 'Owner' : 'Staff'}</Badge>
                    {m.id === me?.id && <span className="text-xs text-subtle">you</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    @{m.username} · {m.followups_this_month} follow-ups this month · last seen {formatWhen(m.last_login)}
                  </p>
                </div>
                {m.id !== me?.id && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    {m.is_active ? 'Active' : 'Off'}
                    <Switch
                      checked={m.is_active}
                      onCheckedChange={(is_active) =>
                        update.mutate(
                          { id: m.id, payload: { is_active } },
                          {
                            onSuccess: () => toast.success(`${m.full_name} ${is_active ? 'can sign in again' : 'can no longer sign in'}`),
                            onError: (err) => toast.error(errorMessage(err)),
                          },
                        )
                      }
                      aria-label={`${m.full_name} active`}
                    />
                  </label>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-sm">{addOpen && <AddStaffForm onDone={() => setAddOpen(false)} />}</DialogContent>
      </Dialog>
    </Card>
  )
}

function AddStaffForm({ onDone }: { onDone: () => void }) {
  const create = useCreateStaff()
  const [form, setForm] = useState({ full_name: '', username: '', phone: '', role: 'staff' as Role, password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const submit = () =>
    create.mutate(form, {
      onSuccess: (m) => {
        toast.success(`${m.full_name} added`, { description: `They sign in as @${m.username}` })
        onDone()
      },
      onError: (err) => {
        if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
        else toast.error(errorMessage(err))
      },
    })
  return (
    <>
      <DialogHeader title="Add a team member" description="Share the username and password with them in person." />
      <DialogBody className="space-y-4">
        <Field label="Full name" error={errors.full_name}>
          <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Username" error={errors.username}>
            <Input autoCapitalize="none" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </Field>
          <Field label="Phone" optional error={errors.phone}>
            <Input type="tel" inputMode="numeric" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
        </div>
        <Field label="Role">
          <Segmented<Role>
            value={form.role}
            onChange={(role) => setForm({ ...form, role })}
            stretch
            options={[
              { value: 'staff', label: 'Staff' },
              { value: 'owner', label: 'Owner' },
            ]}
          />
        </Field>
        <Field label="Temporary password" error={errors.password} hint="At least 6 characters.">
          <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
      </DialogBody>
      <DialogFooter className="mt-2">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button onClick={submit} loading={create.isPending}>Add member</Button>
      </DialogFooter>
    </>
  )
}
