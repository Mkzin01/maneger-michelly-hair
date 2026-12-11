import { addDays, startOfMonth, startOfWeek, endOfMonth, toLisbonDate, toLisbonTime } from '@/lib/dates'

export interface SlotLike {
  id?: string
  starts_at: string
  ends_at: string
  status: string
}

/** Verifica sobreposição com marcações ativas (marcada/confirmada). */
export function findConflict<T extends SlotLike>(
  existing: T[],
  candidate: { id?: string; start: Date; end: Date },
): T | null {
  const s = candidate.start.getTime()
  const e = candidate.end.getTime()
  for (const a of existing) {
    if (candidate.id && a.id === candidate.id) continue
    if (a.status !== 'scheduled' && a.status !== 'confirmed') continue
    const as = new Date(a.starts_at).getTime()
    const ae = new Date(a.ends_at).getTime()
    if (s < ae && as < e) return a
  }
  return null
}

/** Dias (ISO) de uma semana a começar à segunda-feira. */
export function weekDays(iso: string): string[] {
  const start = startOfWeek(iso)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** Grelha do mês (semanas completas, segunda a domingo). */
export function monthGrid(iso: string): string[][] {
  const first = startOfWeek(startOfMonth(iso))
  const last = endOfMonth(iso)
  const weeks: string[][] = []
  let cursor = first
  while (cursor <= last || weeks.length < 5) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cursor, i)))
    cursor = addDays(cursor, 7)
    if (weeks.length >= 6) break
  }
  return weeks
}

// -----------------------------------------------------------------------------
// Dia na agenda (grelha de horas, modo salão) e mensagens da marcação
// -----------------------------------------------------------------------------

export interface AppointmentLike extends SlotLike {
  confirmation_sent_at?: string | null
  reminder_sent_at?: string | null
}

/** O lembrete fica pendente nas 2 horas antes da marcação (pedido: enviar cerca de 1 hora antes). */
export const REMINDER_WINDOW_MINUTES = 120

export const isActiveStatus = (status: string) => status === 'scheduled' || status === 'confirmed'

/** Minutos desde a meia-noite, na hora de Lisboa. */
export function lisbonMinutes(date: Date): number {
  const [h, m] = toLisbonTime(date).split(':').map(Number)
  return h * 60 + m
}

/** Horário habitual do salão (para a grelha do dia e para calcular os períodos livres). */
export const SALON_HOURS = { open: 8, close: 19 }

/** Horas a mostrar na grelha do dia: o horário normal do salão, alargado se houver marcações fora dele. */
export function dayHourRange(items: SlotLike[], openHour = SALON_HOURS.open, closeHour = SALON_HOURS.close): { start: number; end: number } {
  let start = openHour
  let end = closeHour
  for (const a of items) {
    const s = new Date(a.starts_at)
    const e = new Date(a.ends_at)
    start = Math.min(start, Math.floor(lisbonMinutes(s) / 60))
    const endMinutes = toLisbonDate(e) !== toLisbonDate(s) ? 24 * 60 : lisbonMinutes(e)
    end = Math.max(end, Math.ceil(endMinutes / 60))
  }
  return { start: Math.max(0, start), end: Math.min(24, end) }
}

export type ReminderState = 'sent' | 'due' | 'later' | 'none'

/** Estado do lembrete: "due" quando falta pouco para a marcação e ainda não foi enviado. */
export function reminderState(a: AppointmentLike, now: Date): ReminderState {
  if (a.reminder_sent_at) return 'sent'
  if (!isActiveStatus(a.status)) return 'none'
  const minutes = (new Date(a.starts_at).getTime() - now.getTime()) / 60000
  if (minutes <= 0) return 'none'
  return minutes <= REMINDER_WINDOW_MINUTES ? 'due' : 'later'
}

export type ConfirmationState = 'sent' | 'pending' | 'none'

/** Estado da confirmação: pendente enquanto a marcação está ativa, é futura e a mensagem não foi enviada. */
export function confirmationState(a: AppointmentLike, now: Date): ConfirmationState {
  if (a.confirmation_sent_at) return 'sent'
  if (!isActiveStatus(a.status) || new Date(a.starts_at).getTime() <= now.getTime()) return 'none'
  return 'pending'
}

/** Marcação a decorrer agora e a próxima marcação ativa. */
export function currentAndNext<T extends SlotLike>(items: T[], now: Date): { current: T | null; next: T | null } {
  const t = now.getTime()
  const sorted = [...items].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const current =
    sorted.find((a) => (isActiveStatus(a.status) || a.status === 'completed') && new Date(a.starts_at).getTime() <= t && t < new Date(a.ends_at).getTime()) ?? null
  const next = sorted.find((a) => isActiveStatus(a.status) && new Date(a.starts_at).getTime() > t) ?? null
  return { current, next }
}

/** "em 25 min", "em 1 h 10 min" */
export function formatCountdown(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m < 1) return 'agora'
  if (m < 60) return `em ${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `em ${h} h ${r} min` : `em ${h} h`
}

/** "45 min", "1 h", "1 h 30" */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`
}

export interface FreeSlot {
  /** minutos desde a meia-noite (hora de Lisboa) */
  start: number
  end: number
}

/**
 * Períodos livres de um dia dentro do horário do salão (marcações canceladas e faltas
 * não ocupam o horário). Hoje, só a partir da hora atual; dias passados não têm períodos livres.
 */
export function freeSlots(
  items: (SlotLike & { status: string })[],
  day: string,
  now: Date,
  { open = SALON_HOURS.open, close = SALON_HOURS.close, minMinutes = 30 } = {},
): FreeSlot[] {
  const today = toLisbonDate(now)
  if (day < today) return []
  let cursor = open * 60
  if (day === today) cursor = Math.max(cursor, Math.ceil(lisbonMinutes(now) / 15) * 15)
  const busy = items
    .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
    .map((a) => {
      const s = new Date(a.starts_at)
      const e = new Date(a.ends_at)
      const startDay = toLisbonDate(s)
      return {
        start: startDay < day ? 0 : lisbonMinutes(s),
        end: toLisbonDate(e) > day ? 24 * 60 : lisbonMinutes(e),
      }
    })
    .sort((x, y) => x.start - y.start)
  const out: FreeSlot[] = []
  for (const b of busy) {
    const end = Math.min(b.start, close * 60)
    if (end - cursor >= minMinutes) out.push({ start: cursor, end })
    cursor = Math.max(cursor, b.end)
  }
  if (close * 60 - cursor >= minMinutes) out.push({ start: cursor, end: close * 60 })
  return out
}

/** 570 → "09:30" */
export function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
