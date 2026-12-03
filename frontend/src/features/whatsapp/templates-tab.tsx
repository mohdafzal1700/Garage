import { FilePlus2, Image as ImageIcon, Pencil, ShieldAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { MessageLanguage, WaCategory, WaKind, WaTemplate, WaTemplateStatus } from '@/lib/api/types'
import type { Tone } from '@/lib/tones'
import { cn } from '@/lib/utils'
import { TEMPLATE_PLACEHOLDERS, renderSample } from '@/lib/whatsapp'
import { useCreateTemplate, useUpdateTemplate, useWaTemplates } from '@/queries/whatsapp'
import { CategoryBadge, WA_CATEGORY_META, WA_KIND_META, WaPreview, rupees } from './wa-meta'

const STATUS_META: Record<WaTemplateStatus, { label: string; tone: Tone }> = {
  approved: { label: 'Approved', tone: 'emerald' },
  pending: { label: 'Waiting for approval', tone: 'amber' },
  rejected: { label: 'Rejected', tone: 'rose' },
}

const KINDS: WaKind[] = ['due_reminder', 'thank_you', 'followup', 'poster', 'link']

function TemplateCard({ t, owner, onEdit }: { t: WaTemplate; owner: boolean; onEdit: () => void }) {
  const [lang, setLang] = useState<MessageLanguage>('en')
  const text = lang === 'ml' ? t.text_ml || t.text_en : t.text_en
  const status = STATUS_META[t.status]
  return (
    <Card className="flex flex-col">
      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="truncate text-sm font-semibold">{t.name}</h4>
            <p className="text-xs text-muted-foreground">
              {WA_KIND_META[t.kind].label}
              {t.system ? ' · same text as Settings' : ''}
            </p>
          </div>
          <Badge tone={status.tone} dot>
            {status.label}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryBadge category={t.category} />
          {t.has_image && (
            <Badge tone="blue">
              <ImageIcon /> Poster
            </Badge>
          )}
          <span className="text-xs text-muted-foreground">{rupees(t.cost_per_message)} per message</span>
        </div>

        {t.reclassified && (
          <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <ShieldAlert className="mt-px size-3.5 shrink-0" />
            Meta changed this to Marketing because the wording sounds promotional.
          </p>
        )}
        {t.status === 'rejected' && t.rejection_reason && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">{t.rejection_reason}</p>
        )}

        <div className="rounded-xl bg-[#efeae2] p-2.5">
          {t.has_image && (
            <div className="mb-1.5 grid min-h-16 place-items-center rounded-lg bg-gradient-to-br from-primary to-violet-600 px-3 py-3 text-center text-sm font-bold text-white">
              {t.image_title || 'Poster'}
            </div>
          )}
          <p className="line-clamp-5 whitespace-pre-wrap text-[0.75rem] leading-relaxed text-[#111b21]" lang={lang}>
            {renderSample(text)}
          </p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <Segmented
            size="sm"
            value={lang}
            onChange={setLang}
            options={[
              { value: 'en', label: 'EN' },
              { value: 'ml', label: 'മല' },
            ]}
          />
          <span className="text-xs text-muted-foreground">Used {t.uses_30d}× in 30 days</span>
          {owner && (
            <Button variant="secondary" size="xs" onClick={onEdit}>
              <Pencil /> Edit
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

interface Draft {
  name: string
  kind: WaKind
  category: WaCategory
  text_en: string
  text_ml: string
  has_image: boolean
  image_title: string
}

const EMPTY: Draft = { name: '', kind: 'due_reminder', category: 'utility', text_en: '', text_ml: '', has_image: false, image_title: '' }

function TemplateDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing: WaTemplate | null }) {
  const create = useCreateTemplate()
  const update = useUpdateTemplate()
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [lang, setLang] = useState<MessageLanguage>('en')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setLang('en')
    setDraft(
      editing
        ? {
            name: editing.name,
            kind: editing.kind,
            category: editing.requested_category,
            text_en: editing.text_en,
            text_ml: editing.text_ml,
            has_image: editing.has_image,
            image_title: editing.image_title,
          }
        : EMPTY,
    )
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

  const pending = create.isPending || update.isPending
  const onSaved = (t: WaTemplate) => {
    if (t.reclassified) {
      toast.warning(`Meta changed this to Marketing (about ${rupees(t.cost_per_message)} per message).`, {
        description: 'The wording sounds promotional. Keep reminders factual to stay on the cheaper Utility price.',
      })
    } else {
      toast.success(t.system ? 'Saved. This is the same text as Settings.' : 'Submitted for approval')
    }
    onOpenChange(false)
  }
  const onError = (err: unknown) => {
    if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
    else toast.error(errorMessage(err))
  }
  const save = () => {
    if (editing) update.mutate({ id: editing.id, payload: draft }, { onSuccess: onSaved, onError })
    else create.mutate(draft, { onSuccess: onSaved, onError })
  }
  const system = !!editing?.system

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader
          title={editing ? 'Edit template' : 'New template'}
          description="WhatsApp checks every template before it can be used. Approval usually takes a short while."
        />
        <DialogBody className="grid gap-5 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <Field label="Name" error={errors.name}>
              <Input value={draft.name} disabled={system} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={60} placeholder="For example: Tyre check poster" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="What it is for" error={errors.kind}>
                <NativeSelect value={draft.kind} disabled={system} onChange={(e) => setDraft({ ...draft, kind: e.target.value as WaKind })}>
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {WA_KIND_META[k].label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Category" hint={WA_CATEGORY_META[draft.category].hint} error={errors.category}>
                <Segmented
                  value={draft.category}
                  onChange={(category) => setDraft({ ...draft, category })}
                  options={[
                    { value: 'utility', label: 'Utility' },
                    { value: 'marketing', label: 'Marketing' },
                  ]}
                />
              </Field>
            </div>
            <div className="flex items-center justify-between">
              <Segmented
                size="sm"
                value={lang}
                onChange={setLang}
                options={[
                  { value: 'en', label: 'English' },
                  { value: 'ml', label: 'മലയാളം' },
                ]}
              />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Poster image
                <Switch checked={draft.has_image} onCheckedChange={(has_image) => setDraft({ ...draft, has_image })} disabled={system} aria-label="Poster image" />
              </label>
            </div>
            {draft.has_image && (
              <Field label="Poster headline" hint="The problem, in a few words. For example: Brakes squealing?">
                <Input value={draft.image_title} onChange={(e) => setDraft({ ...draft, image_title: e.target.value })} maxLength={60} />
              </Field>
            )}
            <Field error={errors[key]}>
              <Textarea ref={ref} value={text} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} rows={6} maxLength={1000} lang={lang} />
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
            {lang === 'ml' && <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">Have a native speaker check the Malayalam before using it.</p>}
          </div>
          <WaPreview title="Preview" subtitle="Sample customer" text={renderSample(text)} lang={lang} poster={draft.has_image ? draft.image_title || 'Poster' : null} />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} loading={pending}>
            {editing ? (system ? 'Save' : 'Save and resubmit') : 'Submit for approval'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function TemplatesTab({ owner }: { owner: boolean }) {
  const templates = useWaTemplates()
  const [dialog, setDialog] = useState<{ open: boolean; editing: WaTemplate | null }>({ open: false, editing: null })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          A template is the approved wording for one kind of message. Only the filled-in details (name, vehicle, date) change when it is sent.
        </p>
        {owner && (
          <Button onClick={() => setDialog({ open: true, editing: null })}>
            <FilePlus2 /> New template
          </Button>
        )}
      </div>
      {templates.isError ? (
        <ErrorState error={templates.error} onRetry={() => templates.refetch()} />
      ) : templates.isPending ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : templates.data.length === 0 ? (
        <EmptyState icon={<FilePlus2 />} title="No templates yet" description="Create your first template to start sending." />
      ) : (
        <div className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-3')}>
          {templates.data.map((t) => (
            <TemplateCard key={t.id} t={t} owner={owner} onEdit={() => setDialog({ open: true, editing: t })} />
          ))}
        </div>
      )}
      <TemplateDialog open={dialog.open} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} editing={dialog.editing} />
    </div>
  )
}
