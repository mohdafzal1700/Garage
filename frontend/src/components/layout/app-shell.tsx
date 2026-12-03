import { WifiOff } from 'lucide-react'
import { motion } from 'motion/react'
import { Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { ActionsProvider } from '@/features/actions/actions-provider'
import { CommandPalette } from './command-palette'
import { BottomNav, MobileTopBar } from './mobile-nav'
import { useSidebarOpen } from '@/lib/sidebar-state'
import { cn } from '@/lib/utils'
import { Sidebar } from './sidebar'
import { TopBar } from './top-bar'

function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb)
      window.addEventListener('offline', cb)
      return () => {
        window.removeEventListener('online', cb)
        window.removeEventListener('offline', cb)
      }
    },
    () => navigator.onLine,
  )
}

export function AppShell() {
  const location = useLocation()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const online = useOnline()
  const sidebarOpen = useSidebarOpen()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  // Warm up the other screens once the first one has rendered.
  useEffect(() => {
    const prefetch = () => {
      void import('@/pages/customers')
      void import('@/pages/customer-detail')
      void import('@/pages/job-cards')
      void import('@/pages/whatsapp')
      void import('@/pages/voice')
      void import('@/pages/customer-new')
    }
    // iOS Safari has no requestIdleCallback; fall back to a short timer.
    if (typeof window.requestIdleCallback === 'function') {
      const idle = window.requestIdleCallback(prefetch, { timeout: 3000 })
      return () => window.cancelIdleCallback(idle)
    }
    const timer = setTimeout(prefetch, 1500)
    return () => clearTimeout(timer)
  }, [])

  const openSearch = () => setPaletteOpen(true)

  return (
    <ActionsProvider>
      <div className={cn('min-h-dvh transition-[padding] duration-300 ease-out', sidebarOpen ? 'lg:pl-80' : 'lg:pl-24', 'print:!pl-0')}>
        <Sidebar onSearch={openSearch} />
        <MobileTopBar onSearch={openSearch} />
        <TopBar onSearch={openSearch} />
        {!online && (
          <div className="sticky top-14 z-20 flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-medium text-amber-950 lg:top-16">
            <WifiOff className="size-3.5" /> You're offline. Changes will fail until the connection is back.
          </div>
        )}
        <main className="min-h-dvh pb-28 lg:pb-14">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full px-4 pt-5 sm:px-6 lg:pl-[1cm] lg:pr-8 lg:pt-7"
          >
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </motion.div>
        </main>
        <BottomNav onSearch={openSearch} />
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      </div>
    </ActionsProvider>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  )
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  eyebrow?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-sm font-medium text-muted-foreground">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
