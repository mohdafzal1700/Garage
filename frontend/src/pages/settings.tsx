import { CalendarCog, FileUp, MessageCircleMore, ShieldCheck, Store, UsersRound } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/layout/app-shell'
import { ErrorState } from '@/components/ui/feedback'
import { Skeleton } from '@/components/ui/skeleton'
import { GarageTab, PrivacyTab, RulesTab } from '@/features/settings/general-tabs'
import { ImportTab } from '@/features/settings/import-tab'
import { MessagesTab } from '@/features/settings/messages-tab'
import { TeamTab } from '@/features/settings/team-tab'
import { cn } from '@/lib/utils'
import { useSettings } from '@/queries/admin'

const TABS = [
  { id: 'garage', label: 'Garage', icon: Store },
  { id: 'team', label: 'Team', icon: UsersRound },
  { id: 'rules', label: 'Follow-up rules', icon: CalendarCog },
  { id: 'messages', label: 'Message text', icon: MessageCircleMore },
  { id: 'import', label: 'Import', icon: FileUp },
  { id: 'privacy', label: 'Data & privacy', icon: ShieldCheck },
] as const

type TabId = (typeof TABS)[number]['id']

export default function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : 'garage'
  const settings = useSettings()

  return (
    <div>
      <PageHeader title="Settings" description="Garage details, staff, default interval, message text and import." />
      <div className="grid gap-6 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
        <nav className="-mx-4 overflow-x-auto px-4 scrollbar-none lg:mx-0 lg:overflow-visible lg:px-0" aria-label="Settings sections">
          <ul className="flex w-max gap-1 lg:w-auto lg:flex-col">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setParams({ tab: t.id }, { replace: true })}
                  aria-current={tab === t.id ? 'page' : undefined}
                  className={cn(
                    'flex h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-sm font-medium transition-colors',
                    tab === t.id
                      ? 'bg-surface text-foreground shadow-card ring-1 ring-border'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <t.icon className={cn('size-4', tab === t.id ? 'text-primary' : 'text-subtle')} />
                  {t.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          {settings.isError ? (
            <ErrorState error={settings.error} onRetry={() => settings.refetch()} />
          ) : settings.isPending ? (
            <Skeleton className="h-80 rounded-2xl" />
          ) : (
            <>
              {tab === 'garage' && <GarageTab key={settings.dataUpdatedAt} settings={settings.data} />}
              {tab === 'team' && <TeamTab />}
              {tab === 'rules' && <RulesTab key={settings.dataUpdatedAt} settings={settings.data} />}
              {tab === 'messages' && <MessagesTab key={settings.dataUpdatedAt} settings={settings.data} />}
              {tab === 'import' && <ImportTab />}
              {tab === 'privacy' && <PrivacyTab />}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
