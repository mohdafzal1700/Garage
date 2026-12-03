import { ChartColumn, ClipboardList, ListTodo, MessagesSquare, PhoneCall, Settings, UsersRound, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  ownerOnly?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/today', label: 'Today', icon: ListTodo },
  { to: '/customers', label: 'Customers', icon: UsersRound },
  { to: '/job-cards', label: 'Job cards', icon: ClipboardList },
  { to: '/whatsapp', label: 'WhatsApp', icon: MessagesSquare },
  { to: '/voice', label: 'Voice calls', icon: PhoneCall },
  { to: '/reports', label: 'Reports', icon: ChartColumn, ownerOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings, ownerOnly: true },
]
