import { ArrowRight, CalendarCheck, ChartColumn, CircleExclamationPoint, Eye, EyeOff, ListTodo, PhoneMissed, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { Avatar } from '@/components/ui/avatar'
import { APP_NAME, LogoMark, Plate } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { IS_DEMO, errorMessage } from '@/lib/api/client'
import { cn } from '@/lib/utils'
import { useLogin, useMe } from '@/queries/auth'

const DEMO_ACCOUNTS = [
  { username: 'owner', name: 'Suresh Menon', role: 'Owner', hint: 'Everything, incl. reports & settings' },
  { username: 'staff', name: 'Anjali Nair', role: 'Front desk', hint: 'Today, customers & job cards' },
]

export default function LoginPage() {
  const me = useMe()
  const login = useLogin()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const next = params.get('next')
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/today'

  if (me.data) return <Navigate to={target} replace />

  const signIn = (u: string, p: string) =>
    login.mutate({ username: u, password: p }, { onSuccess: () => navigate(target, { replace: true }) })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    signIn(username.trim(), password)
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <BrandPanel />

      <main className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md rounded-[2rem] border border-white/70 glass-pop p-6 shadow-pop sm:p-9">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark className="size-10" />
            <span className="text-lg font-semibold tracking-tight">{APP_NAME}</span>
          </div>

          <h1 className="text-[1.75rem] font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Sign in to see who to follow up today.</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
            <Field label="Username" htmlFor="username">
              <Input
                id="username"
                autoComplete="username"
                autoCapitalize="none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. owner"
                required
              />
            </Field>
            <Field label="Password" htmlFor="password">
              <div className="relative">
                <Input
                  id="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-subtle hover:bg-muted hover:text-foreground"
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>

            {login.isError && (
              <div
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
                role="alert"
              >
                <CircleExclamationPoint className="size-4 shrink-0" />
                {errorMessage(login.error)}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" loading={login.isPending && !!username}>
              Sign in <ArrowRight />
            </Button>
          </form>

          {IS_DEMO && (
            <div className="mt-10">
              <div className="flex items-center gap-3 text-xs font-medium text-subtle">
                <span className="h-px flex-1 bg-border" />
                TRY THE DEMO
                <span className="h-px flex-1 bg-border" />
              </div>
              <div className="mt-4 grid gap-2.5">
                {DEMO_ACCOUNTS.map((a) => (
                  <button
                    key={a.username}
                    type="button"
                    disabled={login.isPending}
                    onClick={() => {
                      setUsername(a.username)
                      signIn(a.username, 'demo123')
                    }}
                    className="group flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-pop disabled:opacity-60"
                  >
                    <Avatar name={a.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">
                        {a.name} <span className="font-normal text-muted-foreground">· {a.role}</span>
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{a.hint}</span>
                    </span>
                    <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </button>
                ))}
              </div>
              <p className="mt-4 text-center text-xs text-subtle">
                Password for both: <code className="rounded bg-muted px-1.5 py-0.5 font-mono">demo123</code> · data stays in this
                browser
              </p>
            </div>
          )}

          {!IS_DEMO && (
            <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-subtle">
              <ShieldCheck className="size-3.5" /> Secure session sign-in
            </p>
          )}
        </div>
      </main>
    </div>
  )
}

function BrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-[#0a1020] p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'radial-gradient(40rem 28rem at 10% 0%, rgba(37,99,235,0.45), transparent 60%), radial-gradient(36rem 26rem at 100% 100%, rgba(139,92,246,0.35), transparent 60%)',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
        style={{
          backgroundImage:
            'linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
        aria-hidden
      />

      <div className="relative flex items-center gap-3">
        <LogoMark className="size-10" />
        <span className="text-lg font-semibold tracking-tight">{APP_NAME}</span>
      </div>

      <div className="relative max-w-lg">
        <h2 className="text-[2.5rem] font-semibold leading-[1.1] tracking-tight">
          Know who is due, follow up, and{' '}
          <span className="bg-linear-to-r from-sky-300 to-violet-300 bg-clip-text text-transparent">see who came back.</span>
        </h2>
        <ul className="mt-8 space-y-4 text-[0.9375rem] text-white/75">
          {[
            { icon: ListTodo, text: 'A Today list of overdue, callbacks and upcoming services' },
            { icon: CalendarCheck, text: 'Every call ends with a result and a next date, nobody falls through' },
            { icon: ChartColumn, text: 'A monthly report: followed up, booked, came in, billed' },
          ].map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <Icon className="size-4.5" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>

      <PreviewStack />
    </aside>
  )
}

/** Decorative mini cards echoing the Today screen. */
function PreviewStack() {
  const cards = [
    { name: 'Anil Kumar', reg: 'KL07BX4521', car: 'Maruti Swift', tag: '12 days overdue', tone: 'bg-rose-400/20 text-rose-200 ring-rose-300/30', rotate: '-rotate-2' },
    { name: 'Sreeja Nair', reg: 'KL41F7310', car: 'Hyundai i20', tag: 'Callback today', tone: 'bg-amber-400/20 text-amber-100 ring-amber-300/30', rotate: 'rotate-1 translate-x-10' },
  ]
  return (
    <div className="relative h-44" aria-hidden>
      {cards.map((c, i) => (
        <div
          key={c.name}
          className={cn(
            'absolute w-[21.25rem] rounded-2xl border border-white/10 bg-white/[0.07] p-4 shadow-2xl backdrop-blur-md',
            c.rotate,
            i === 0 ? 'left-0 top-0' : 'left-24 top-20',
          )}
        >
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-white/15 text-sm font-semibold">
              {c.name.split(' ').map((p) => p[0]).join('')}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{c.name}</p>
              <div className="mt-1 flex items-center gap-2">
                <Plate value={c.reg} size="xs" />
                <span className="text-xs text-white/60">{c.car}</span>
              </div>
            </div>
            <span className={cn('rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ring-1', c.tone)}>{c.tag}</span>
          </div>
          {i === 1 && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-white/60">
              <PhoneMissed className="size-3.5" /> No answer · yesterday · Anjali
            </p>
          )}
        </div>
      ))}
    </div>
  )
}
