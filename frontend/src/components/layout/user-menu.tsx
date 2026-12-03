import { LogOut, RotateCcw, Settings } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/menu'
import { IS_DEMO } from '@/lib/api/client'
import { useResetDemo } from '@/queries/admin'
import { useLogout, useMe } from '@/queries/auth'

export function UserMenu({ children, align = 'end' }: { children: ReactNode; align?: 'start' | 'end' }) {
  const me = useMe().data
  const logout = useLogout()
  const reset = useResetDemo()
  const navigate = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-60">
        <div className="px-2.5 py-2">
          <p className="truncate text-sm font-semibold">{me?.full_name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {me?.role === 'owner' ? 'Owner' : 'Staff'} · {me?.business.name}
          </p>
        </div>
        <DropdownMenuSeparator />
        {me?.role === 'owner' && (
          <DropdownMenuItem onSelect={() => navigate('/settings')}>
            <Settings /> Settings
          </DropdownMenuItem>
        )}
        {IS_DEMO && (
          <DropdownMenuItem
            onSelect={() =>
              reset.mutate(undefined, { onSuccess: () => toast.success('Demo data reset to a fresh sample') })
            }
          >
            <RotateCcw /> Reset demo data
          </DropdownMenuItem>
        )}
        <DropdownMenuItem destructive onSelect={() => logout.mutate()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
