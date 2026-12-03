import { Copy, ExternalLink, Phone } from 'lucide-react'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { WhatsAppIcon } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { IS_DEMO } from '@/lib/api/client'
import type { Channel, VehicleSearchResult } from '@/lib/api/types'
import { formatPhone, telHref, whatsappHref } from '@/lib/format'
import { DEFAULT_TEMPLATE_EN, DEFAULT_TEMPLATE_ML, renderTemplate } from '@/lib/whatsapp'
import { useSettings } from '@/queries/admin'
import { useSendWhatsApp } from '@/queries/whatsapp'
import { useMe } from '@/queries/auth'
import { FollowUpSheet } from '../followup/followup-sheet'
import { JobCardSheet } from '../jobcards/job-card-sheet'
import { NewJobCardSheet } from '../jobcards/new-job-card-sheet'
import { ActionsContext, type Actions, type ContactTarget, type FollowUpTarget } from './context'

interface WhatsAppPreview {
  target: ContactTarget
  text: string
}

/**
 * Owns the app-wide panels (follow-up, job card, new job card, WhatsApp preview)
 * so any screen can open them: Today, Customers, Job cards, command palette.
 */
export function ActionsProvider({ children }: { children: ReactNode }) {
  const settings = useSettings().data
  const me = useMe().data
  const { mutate: logWhatsApp } = useSendWhatsApp()

  const [followUp, setFollowUp] = useState<{ target: FollowUpTarget; channel?: Channel; nonce: number } | null>(null)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [jobId, setJobId] = useState<number | null>(null)
  const [jobOpen, setJobOpen] = useState(false)
  const [newJob, setNewJob] = useState<{ preset: VehicleSearchResult | null; nonce: number }>({ preset: null, nonce: 0 })
  const [newJobOpen, setNewJobOpen] = useState(false)
  const [waPreview, setWaPreview] = useState<WhatsAppPreview | null>(null)

  const openFollowUp = useCallback((target: FollowUpTarget, channel?: Channel) => {
    setFollowUp({ target, channel, nonce: Date.now() })
    setFollowUpOpen(true)
  }, [])

  const call = useCallback(
    (target: ContactTarget) => {
      if (target.customer.do_not_contact) {
        toast.error(`${target.customer.name} asked not to be contacted.`)
        return
      }
      if (IS_DEMO) {
        toast(`Demo: calling ${formatPhone(target.customer.phone)}`, {
          description: 'No real call is placed in demo mode.',
          icon: <Phone className="size-4 text-emerald-600" />,
        })
      } else {
        window.location.href = telHref(target.customer.phone)
      }
      // Tapping call alone doesn't count: ask for the result straight away.
      if (target.followUp) openFollowUp(target.followUp, 'call')
    },
    [openFollowUp],
  )

  const whatsapp = useCallback(
    (target: ContactTarget) => {
      if (target.customer.do_not_contact) {
        toast.error(`${target.customer.name} asked not to be contacted.`)
        return
      }
      const lang = settings?.message_language ?? 'en'
      const template =
        lang === 'ml'
          ? (settings?.message_template_ml ?? DEFAULT_TEMPLATE_ML)
          : (settings?.message_template_en ?? DEFAULT_TEMPLATE_EN)
      const text = renderTemplate(template, {
        customerName: target.customer.name,
        vehicle: target.vehicle,
        dueDate: target.dueDate,
        garageName: settings?.name ?? me?.business.name ?? 'our garage',
        garagePhone: formatPhone(settings?.phone ?? me?.business.phone ?? ''),
      })
      // Record it in the WhatsApp history, so the counters, Today chip and rules can see it.
      logWhatsApp(
        {
          customer_id: target.customer.id,
          vehicle_id: target.vehicle?.id ?? null,
          cycle_id: target.followUp?.cycle_id ?? null,
          kind: 'due_reminder',
          template_key: 'due_reminder',
          language: lang,
          text,
          mode: 'tap',
        },
        { onSuccess: ({ warnings }) => warnings.forEach((w) => toast.warning(w)) },
      )
      if (IS_DEMO) {
        setWaPreview({ target, text })
        return
      }
      window.open(whatsappHref(target.customer.phone, text), '_blank', 'noopener')
      if (target.followUp) openFollowUp(target.followUp, 'whatsapp')
    },
    [settings, me, openFollowUp, logWhatsApp],
  )

  const openJobCard = useCallback((id: number) => {
    setJobId(id)
    setJobOpen(true)
  }, [])

  const newJobCard = useCallback((vehicle?: VehicleSearchResult | null) => {
    setNewJob({ preset: vehicle ?? null, nonce: Date.now() })
    setNewJobOpen(true)
  }, [])

  const actions = useMemo<Actions>(
    () => ({ openFollowUp, call, whatsapp, openJobCard, newJobCard }),
    [openFollowUp, call, whatsapp, openJobCard, newJobCard],
  )

  const closePreview = () => {
    const target = waPreview?.target
    setWaPreview(null)
    if (target?.followUp) openFollowUp(target.followUp, 'whatsapp')
  }

  return (
    <ActionsContext.Provider value={actions}>
      {children}
      <FollowUpSheet
        target={followUp?.target ?? null}
        channel={followUp?.channel}
        nonce={followUp?.nonce ?? 0}
        open={followUpOpen}
        onOpenChange={setFollowUpOpen}
      />
      <JobCardSheet jobId={jobId} open={jobOpen} onOpenChange={setJobOpen} />
      <NewJobCardSheet
        open={newJobOpen}
        onOpenChange={setNewJobOpen}
        preset={newJob.preset}
        nonce={newJob.nonce}
        onCreated={openJobCard}
      />
      <Dialog open={!!waPreview} onOpenChange={(o) => !o && closePreview()}>
        <DialogContent className="max-w-sm">
          <DialogHeader
            icon={
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#25D366]/15 text-[#0f7a40] dark:text-[#5be38f]">
                <WhatsAppIcon className="size-5" />
              </span>
            }
            title="WhatsApp message"
            description={`Demo mode: nothing is sent. Staff send it themselves from WhatsApp to ${waPreview ? formatPhone(waPreview.target.customer.phone) : ''}.`}
          />
          <DialogBody>
            <div className="rounded-2xl bg-[#e5ddd5] p-4 dark:bg-[#0b141a]">
              <div className="relative ml-auto max-w-[92%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[0.8125rem] leading-relaxed text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
                {waPreview?.text}
                <span className="mt-1 block text-right text-[0.625rem] text-[#667781] dark:text-[#8696a0]">now ✓✓</span>
              </div>
            </div>
          </DialogBody>
          <DialogFooter className="mt-3">
            <Button
              variant="secondary"
              onClick={() => {
                if (waPreview) void navigator.clipboard?.writeText(waPreview.text)
                toast.success('Message copied')
              }}
            >
              <Copy /> Copy
            </Button>
            <Button
              variant="secondary"
              onClick={() => waPreview && window.open(whatsappHref(waPreview.target.customer.phone, waPreview.text), '_blank', 'noopener')}
            >
              <ExternalLink /> Open WhatsApp
            </Button>
            <Button onClick={closePreview}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ActionsContext.Provider>
  )
}
