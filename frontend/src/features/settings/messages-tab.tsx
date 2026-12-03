import { ExternalLink, RotateCcw } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { WhatsAppIcon } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { ApiError, errorMessage } from '@/lib/api/client'
import type { BusinessSettings, MessageLanguage } from '@/lib/api/types'
import { formatPhone } from '@/lib/format'
import { DEFAULT_TEMPLATE_EN, DEFAULT_TEMPLATE_ML, TEMPLATE_PLACEHOLDERS, renderSample } from '@/lib/whatsapp'
import { useUpdateSettings } from '@/queries/admin'

export function MessagesTab({ settings }: { settings: BusinessSettings }) {
  const update = useUpdateSettings()
  const [lang, setLang] = useState<MessageLanguage>(settings.message_language)
  const [editing, setEditing] = useState<MessageLanguage>(settings.message_language)
  const [templates, setTemplates] = useState({ en: settings.message_template_en, ml: settings.message_template_ml })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const ref = useRef<HTMLTextAreaElement>(null)
  const text = templates[editing]

  const insert = (key: string) => {
    const el = ref.current
    const token = `{${key}}`
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = text.slice(0, start) + token + text.slice(end)
    setTemplates({ ...templates, [editing]: next })
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const save = () =>
    update.mutate(
      { message_language: lang, message_template_en: templates.en, message_template_ml: templates.ml },
      {
        onSuccess: () => {
          setErrors({})
          toast.success('Message text saved')
        },
        onError: (err) => {
          if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
          else toast.error(errorMessage(err))
        },
      },
    )

  const preview = renderSample(text, { garage: settings.name, garage_phone: formatPhone(settings.phone) })

  return (
    <Card>
      <CardHeader
        title="Service due reminder"
        description="The wording of the due-date reminder. It is used by the WhatsApp button and by automatic sending."
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link to="/whatsapp?tab=templates">
              <ExternalLink /> All templates and rules
            </Link>
          </Button>
        }
      />
      <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18.75rem]">
        <div className="space-y-4">
          <Field label="Send in" hint="The language staff will use by default.">
            <Segmented
              value={lang}
              onChange={setLang}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ml', label: 'മലയാളം' },
              ]}
            />
          </Field>
          <div className="flex items-center justify-between">
            <Segmented
              size="sm"
              value={editing}
              onChange={setEditing}
              options={[
                { value: 'en', label: 'Edit English' },
                { value: 'ml', label: 'Edit Malayalam' },
              ]}
            />
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setTemplates({ ...templates, [editing]: editing === 'en' ? DEFAULT_TEMPLATE_EN : DEFAULT_TEMPLATE_ML })}
            >
              <RotateCcw /> Default
            </Button>
          </div>
          <Field error={errors[`message_template_${editing}`]}>
            <Textarea
              ref={ref}
              value={text}
              onChange={(e) => setTemplates({ ...templates, [editing]: e.target.value })}
              rows={6}
              maxLength={1000}
              lang={editing}
            />
          </Field>
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Insert</p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_PLACEHOLDERS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => insert(p.key)}
                  className="rounded-lg border border-border bg-surface-2 px-2 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  title={p.label}
                >
                  {`{${p.key}}`}
                </button>
              ))}
            </div>
          </div>
          {editing === 'ml' && (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              Have a native speaker check the Malayalam text before sending it to customers.
            </p>
          )}
          <div className="flex justify-end">
            <Button onClick={save} loading={update.isPending}>
              Save message
            </Button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Preview</p>
          <div className="overflow-hidden rounded-3xl border border-border">
            <div className="flex items-center gap-2.5 bg-[#008069] px-4 py-3 text-white dark:bg-[#202c33]">
              <WhatsAppIcon className="size-5" />
              <div>
                <p className="text-sm font-semibold">Anil</p>
                <p className="text-[0.6875rem] opacity-80">+91 98470 12345</p>
              </div>
            </div>
            <div className="min-h-56 bg-[#efeae2] p-4 dark:bg-[#0b141a]">
              <div className="ml-auto max-w-[95%] whitespace-pre-wrap rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[0.8125rem] leading-relaxed text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]" lang={editing}>
                {preview}
                <span className="mt-1 block text-right text-[0.625rem] text-[#667781] dark:text-[#8696a0]">10:42 ✓✓</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
