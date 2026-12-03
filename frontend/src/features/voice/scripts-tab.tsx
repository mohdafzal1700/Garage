import { FilePlus2, Pencil, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { ErrorState } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { WaPreview } from '@/features/whatsapp/wa-meta'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { MessageLanguage, VoiceScript } from '@/lib/api/types'
import { TEMPLATE_PLACEHOLDERS, renderSample } from '@/lib/whatsapp'
import { useCreateScript, useUpdateScript, useVoiceScripts } from '@/queries/voice'
import { canSpeak, formatSeconds, speak } from './voice-meta'

function listen(text: string, lang: MessageLanguage) {
  const result = speak(renderSample(text), lang)
  if (result === 'no-voice') toast('This computer has no Malayalam voice. Try English, or install one in the system settings.')
  if (result === 'unsupported') toast('This browser cannot speak text aloud.')
}

function ScriptCard({ s, owner, onEdit }: { s: VoiceScript; owner: boolean; onEdit: () => void }) {
  const [lang, setLang] = useState<MessageLanguage>('en')
  const text = lang === 'ml' ? s.text_ml || s.text_en : s.text_en
  return (
    <Card className="flex flex-col">
      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="truncate text-sm font-semibold">{s.name}</h4>
            <p className="text-xs text-muted-foreground">About {formatSeconds(s.seconds_est)} · used {s.uses_30d}× in 30 days</p>
          </div>
          <Badge tone="blue">Press 1 · Press 9</Badge>
        </div>
        <p className="rounded-xl bg-[#efeae2] p-3 text-[0.8125rem] leading-relaxed text-[#111b21]" lang={lang}>
          {renderSample(text)}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2">
          <Segmented
            size="sm"
            value={lang}
            onChange={setLang}
            options={[
              { value: 'en', label: 'EN' },
              { value: 'ml', label: 'മല' },
            ]}
          />
          <div className="flex items-center gap-2">
            {canSpeak() && (
              <Button variant="ghost" size="xs" onClick={() => listen(text, lang)}>
                <Volume2 /> Listen
              </Button>
            )}
            {owner && (
              <Button variant="secondary" size="xs" onClick={onEdit}>
                <Pencil /> Edit
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

interface Draft {
  name: string
  text_en: string
  text_ml: string
}
const EMPTY: Draft = {
  name: '',
  text_en: 'Hello {customer}, this is {garage}. Write your message here. Press 1 to book a slot, or press 9 if you do not want these calls.',
  text_ml: '',
}

function ScriptDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing: VoiceScript | null }) {
  const create = useCreateScript()
  const update = useUpdateScript()
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [lang, setLang] = useState<MessageLanguage>('en')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setLang('en')
    setDraft(editing ? { name: editing.name, text_en: editing.text_en, text_ml: editing.text_ml } : EMPTY)
  }, [open, editing])

  const key = lang === 'ml' ? 'text_ml' : 'text_en'
  const text = draft[key]
  const insert = (placeholder: string) => {
    const el = ref.current
    const token = `{${placeholder}}`
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    setDraft({ ...draft, [key]: text.slice(0, start) + token + text.slice(end) })
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const done = () => {
    toast.success(editing ? 'Script saved' : 'Script added')
    onOpenChange(false)
  }
  const fail = (err: unknown) => {
    if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
    else toast.error(errorMessage(err))
  }
  const save = () =>
    editing ? update.mutate({ id: editing.id, payload: draft }, { onSuccess: done, onError: fail }) : create.mutate(draft, { onSuccess: done, onError: fail })

  const seconds = Math.max(5, Math.round(draft.text_en.length / 14))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader title={editing ? 'Edit script' : 'New script'} description="Keep it under about 40 seconds. Always say who is calling, then tell the listener to press 1 to book and 9 to stop." />
        <DialogBody className="grid gap-5 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <Field label="Name" error={errors.name}>
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={60} placeholder="For example: Tyre check" />
            </Field>
            <Segmented
              size="sm"
              value={lang}
              onChange={setLang}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ml', label: 'മലയാളം' },
              ]}
            />
            <Field error={errors[key]} hint={lang === 'en' ? `About ${formatSeconds(seconds)} when spoken` : 'Have a native speaker check the Malayalam.'}>
              <Textarea ref={ref} value={text} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} rows={6} maxLength={700} lang={lang} />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_PLACEHOLDERS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => insert(p.key)}
                  title={p.label}
                  className="rounded-lg border border-border bg-surface-2 px-2 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                >{`{${p.key}}`}</button>
              ))}
            </div>
          </div>
          <WaPreview
            title="Call preview"
            subtitle="Sample customer"
            text={renderSample(text)}
            lang={lang}
            footer={
              canSpeak() ? (
                <Button variant="secondary" size="xs" onClick={() => listen(text, lang)}>
                  <Volume2 /> Listen
                </Button>
              ) : undefined
            }
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} loading={create.isPending || update.isPending}>
            {editing ? 'Save' : 'Add script'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ScriptsTab({ owner }: { owner: boolean }) {
  const scripts = useVoiceScripts()
  const [dialog, setDialog] = useState<{ open: boolean; editing: VoiceScript | null }>({ open: false, editing: null })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          A script is the message the call plays. The customer presses <b>1</b> to book or <b>9</b> to stop the calls. “Listen” plays it with this browser’s own voice, so
          you can check the wording. Calls use the owner’s recorded voice.
        </p>
        {owner && (
          <Button onClick={() => setDialog({ open: true, editing: null })}>
            <FilePlus2 /> New script
          </Button>
        )}
      </div>
      {scripts.isError ? (
        <ErrorState error={scripts.error} onRetry={() => scripts.refetch()} />
      ) : scripts.isPending ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {scripts.data.map((s) => (
            <ScriptCard key={s.id} s={s} owner={owner} onEdit={() => setDialog({ open: true, editing: s })} />
          ))}
        </div>
      )}
      <ScriptDialog open={dialog.open} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} editing={dialog.editing} />
    </div>
  )
}
