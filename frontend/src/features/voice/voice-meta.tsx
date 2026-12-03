import { Clock, Phone, PhoneCall, PhoneIncoming, PhoneMissed, PhoneOff, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { MessageLanguage, VoiceConfig, VoiceOutcome, VoiceStatus } from '@/lib/api/types'
import type { Tone } from '@/lib/tones'

export const VOICE_STATUS_META: Record<VoiceStatus, { label: string; tone: Tone; icon: LucideIcon }> = {
  scheduled: { label: 'Scheduled', tone: 'violet', icon: Clock },
  ringing: { label: 'Ringing', tone: 'amber', icon: PhoneCall },
  in_call: { label: 'In call', tone: 'blue', icon: Phone },
  answered: { label: 'Answered', tone: 'emerald', icon: PhoneIncoming },
  no_answer: { label: 'No answer', tone: 'neutral', icon: PhoneMissed },
  busy: { label: 'Busy', tone: 'neutral', icon: PhoneOff },
  failed: { label: 'Failed', tone: 'rose', icon: TriangleAlert },
}

export const VOICE_OUTCOME_META: Record<VoiceOutcome, { label: string; tone: Tone } | null> = {
  booking_requested: { label: 'Pressed 1: wants to book', tone: 'emerald' },
  opted_out: { label: 'Pressed 9: stop calls', tone: 'rose' },
  listened: { label: 'Listened, pressed nothing', tone: 'neutral' },
  none: null,
}

export function VoiceStatusBadge({ status }: { status: VoiceStatus }) {
  const meta = VOICE_STATUS_META[status]
  return (
    <Badge tone={meta.tone}>
      <meta.icon />
      {meta.label}
    </Badge>
  )
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** Are calls allowed right now under the garage's calling hours? */
export function withinCallingHours(config: VoiceConfig, at = new Date()) {
  if (!config.enforce_hours) return true
  const t = at.getHours() * 60 + at.getMinutes()
  return t >= toMinutes(config.calling_start) && t < toMinutes(config.calling_end)
}

export function formatSeconds(s: number) {
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`
}

/* -------------------------------------------------------- browser voice */

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

const wantedLang = (lang: MessageLanguage) => (lang === 'ml' ? 'ml-IN' : 'en-IN')

function voiceFor(lang: MessageLanguage): SpeechSynthesisVoice | undefined {
  const want = wantedLang(lang).toLowerCase()
  const voices = window.speechSynthesis.getVoices()
  return voices.find((v) => v.lang.replace('_', '-').toLowerCase() === want) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang))
}

/** Speaks with the browser's own voice. Malayalam only works if this computer has a Malayalam voice. */
export function speak(text: string, lang: MessageLanguage): 'ok' | 'no-voice' | 'unsupported' {
  if (!canSpeak()) return 'unsupported'
  const voice = voiceFor(lang)
  if (!voice && lang === 'ml') return 'no-voice'
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = wantedLang(lang)
  if (voice) u.voice = voice
  synth.speak(u)
  return 'ok'
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel()
}
