import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { lazy, useEffect } from 'react'
import { Navigate, RouterProvider, createBrowserRouter, isRouteErrorResponse, useRouteError } from 'react-router'
import { Toaster } from 'sonner'
import { AppShell } from '@/components/layout/app-shell'
import { RequireAuth, RequireOwner } from '@/components/layout/guards'
import { Button } from '@/components/ui/button'
import { ErrorState } from '@/components/ui/feedback'
import { TooltipProvider } from '@/components/ui/menu'
import { onUnauthenticated } from '@/lib/api/client'
import { qk, queryClient } from '@/lib/query-client'
import LoginPage from '@/pages/login'
import NotFoundPage from '@/pages/not-found'
import TodayPage from '@/pages/today'

// Today (the landing screen) ships in the main bundle; other screens load on
// demand and are prefetched while the browser is idle (see AppShell).
const CustomersPage = lazy(() => import('@/pages/customers'))
const CustomerDetailPage = lazy(() => import('@/pages/customer-detail'))
const NewCustomerPage = lazy(() => import('@/pages/customer-new'))
const JobCardsPage = lazy(() => import('@/pages/job-cards'))
const WhatsAppPage = lazy(() => import('@/pages/whatsapp'))
const VoicePage = lazy(() => import('@/pages/voice'))
const ReportsPage = lazy(() => import('@/pages/reports'))
const SettingsPage = lazy(() => import('@/pages/settings'))

function RouteError() {
  const error = useRouteError()
  return (
    <div className="mx-auto max-w-md p-6 pt-24">
      <ErrorState error={isRouteErrorResponse(error) ? new Error(error.statusText) : error} />
      <div className="mt-4 flex justify-center">
        <Button variant="secondary" onClick={() => window.location.assign('/today')}>
          Back to Today
        </Button>
      </div>
    </div>
  )
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      { path: 'today', element: <TodayPage /> },
      { path: 'customers', element: <CustomersPage /> },
      { path: 'customers/new', element: <NewCustomerPage /> },
      { path: 'customers/:id', element: <CustomerDetailPage /> },
      { path: 'job-cards', element: <JobCardsPage /> },
      { path: 'whatsapp', element: <WhatsAppPage /> },
      { path: 'voice', element: <VoicePage /> },
      {
        path: 'reports',
        element: (
          <RequireOwner>
            <ReportsPage />
          </RequireOwner>
        ),
      },
      {
        path: 'settings',
        element: (
          <RequireOwner>
            <SettingsPage />
          </RequireOwner>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

export default function App() {
  // A request that comes back "not logged in" (expired session) sends the user to login.
  useEffect(
    () =>
      onUnauthenticated(() => {
        if (queryClient.getQueryData(qk.me)) void queryClient.resetQueries({ queryKey: qk.me })
      }),
    [],
  )

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={300}>
          <RouterProvider router={router} />
          <Toaster
            theme="light"
            position="top-center"
            richColors
            closeButton
            toastOptions={{ className: 'font-sans !rounded-2xl' }}
            offset={{ top: 16 }}
            mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
          />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  )
}
