import { Ban, Phone } from 'lucide-react'
import { WhatsAppIcon } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/menu'
import { cn } from '@/lib/utils'
import { useActions, type ContactTarget } from './context'

/** Call + WhatsApp, blocked for "do not contact" customers. */
export function ContactButtons({
  target,
  compact = false,
  className,
}: {
  target: ContactTarget
  compact?: boolean
  className?: string
}) {
  const actions = useActions()
  const dnc = target.customer.do_not_contact
  const tip = dnc ? 'Do not contact: calls and messages are blocked' : undefined

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Tooltip content={tip}>
        <span className={cn(compact ? '' : 'flex-1 sm:flex-none')}>
          <Button
            variant={dnc ? 'secondary' : 'call'}
            size={compact ? 'icon-sm' : 'sm'}
            disabled={dnc}
            onClick={() => actions.call(target)}
            className={cn(!compact && 'w-full sm:w-auto')}
            aria-label={`Call ${target.customer.name}`}
          >
            {dnc ? <Ban /> : <Phone />}
            {!compact && 'Call'}
          </Button>
        </span>
      </Tooltip>
      <Tooltip content={tip ?? 'Send WhatsApp message'}>
        <span>
          <Button
            variant={dnc ? 'secondary' : 'whatsapp'}
            size="icon-sm"
            disabled={dnc}
            onClick={() => actions.whatsapp(target)}
            aria-label={`WhatsApp ${target.customer.name}`}
          >
            <WhatsAppIcon />
          </Button>
        </span>
      </Tooltip>
    </div>
  )
}
