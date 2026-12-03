import { LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { LogoMark } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { ApiError } from '@/lib/api/client'
import { useIsOwner, useMe } from '@/queries/auth'

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="size-12 animate-pulse" />
        <p className="text-sm text-muted-foreground">Loading your garage…</p>
      </div>
    </div>
  )
}

/** Session check against /api/auth/me/ (Django session cookie). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe()
  const location = useLocation()
  if (me.isPending) return <Splash />
  if (me.isError) {
    if (me.error instanceof ApiError && me.error.isUnauthenticated) {
      const next = encodeURIComponent(location.pathname + location.search)
      return <Navigate to={`/login?next=${next}`} replace />
    }
    return (
      <div className="mx-auto max-w-md p-6 pt-24">
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      </div>
    )
  }
  return children
}

/** Reports and settings are for the garage owner (staff access is limited). */
export function RequireOwner({ children }: { children: ReactNode }) {
  const isOwner = useIsOwner()
  if (!isOwner) {
    return (
      <EmptyState
        className="mt-10"
        icon={<LockKeyhole />}
        title="Only the owner can open this"
        description="Reports and settings are limited to the garage owner. Ask them if you need access."
        action={
          <Button asChild variant="secondary">
            <Link to="/today">Back to Today</Link>
          </Button>
        }
      />
    )
  }
  return children
}
