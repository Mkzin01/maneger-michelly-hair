/**
 * Utilitários de datas, sempre no fuso horário de Portugal (Europe/Lisbon),
 * independentemente do fuso configurado no dispositivo.
 * Datas "de calendário" são representadas como strings ISO `AAAA-MM-DD`.
 */
export const TZ = 'Europe/Lisbon'
export const LOCALE = 'pt-PT'

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function lisbonParts(date: Date) {
  const p: Record<string, string> = {}
  for (const part of partsFormatter.formatToParts(date)) p[part.type] = part.value
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Data de calendário (Lisboa) de um instante. */
export function toLisbonDate(date: Date): string {
  const p = lisbonParts(date)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** Hora (Lisboa) `HH:MM` de um instante. */
export function toLisbonTime(date: Date): string {
  const p = lisbonParts(date)
  return `${pad(p.hour)}:${pad(p.minute)}`
}

/** Hoje em Lisboa. */
export function todayISO(now: Date = new Date()): string {
  return toLisbonDate(now)
}

function isoToUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Número de dias de calendário entre duas datas ISO (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((isoToUtcMs(b) - isoToUtcMs(a)) / 86_400_000)
}

export function addDays(iso: string, days: number): string {
  const d = new Date(isoToUtcMs(iso) + days * 86_400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export function addMonths(iso: string, months: number): string {
  const [y, m] = iso.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}-01`
}

/** O mesmo dia no mês anterior (31/03 → 28/02 ou 29/02). */
export function sameDayPreviousMonth(iso: string): string {
  const prevStart = addMonths(iso, -1)
  const lastDay = Number(endOfMonth(prevStart).slice(8, 10))
  return `${prevStart.slice(0, 8)}${pad(Math.min(Number(iso.slice(8, 10)), lastDay))}`
}

/** Segunda-feira da semana da data. */
export function startOfWeek(iso: string): string {
  const dow = new Date(isoToUtcMs(iso)).getUTCDay() // 0 = domingo
  return addDays(iso, dow === 0 ? -6 : 1 - dow)
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

export function endOfMonth(iso: string): string {
  return addDays(addMonths(startOfMonth(iso), 1), -1)
}

export function dayOfWeek(iso: string): number {
  return new Date(isoToUtcMs(iso)).getUTCDay()
}

/**
 * Converte data + hora locais de Lisboa num instante UTC (lida com hora de verão).
 */
export function lisbonToDate(dateISO: string, time: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const target = Date.UTC(y, m - 1, d, hh, mm)
  let guess = target
  for (let i = 0; i < 3; i++) {
    const p = lisbonParts(new Date(guess))
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
    const diff = asUtc - target
    if (diff === 0) break
    guess -= diff
  }
  return new Date(guess)
}

const dateFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' })
const dateLongFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
const dateMediumFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
const monthFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', month: 'long', year: 'numeric' })
const monthShortFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', month: 'short' })
const weekdayShortFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', weekday: 'short' })

const isoDate = (iso: string) => new Date(isoToUtcMs(iso))

/** 01/11/2026 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return dateFmt.format(isoDate(iso.slice(0, 10)))
}

/** domingo, 1 de novembro */
export function formatDateLong(iso: string): string {
  return dateLongFmt.format(isoDate(iso))
}

/** 1 de nov. de 2026 */
export function formatDateMedium(iso: string | null | undefined): string {
  if (!iso) return '—'
  return dateMediumFmt.format(isoDate(iso.slice(0, 10)))
}

export function formatMonth(iso: string): string {
  return monthFmt.format(isoDate(startOfMonth(iso)))
}

export function formatMonthShort(iso: string): string {
  return monthShortFmt.format(isoDate(startOfMonth(iso))).replace('.', '')
}

export function formatWeekdayShort(iso: string): string {
  return weekdayShortFmt.format(isoDate(iso)).replace('.', '')
}

/** Instante → "01/11/2026 14:30" (Lisboa). */
export function formatDateTime(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value
  return `${formatDate(toLisbonDate(d))} ${toLisbonTime(d)}`
}

/** "há 3 dias", "hoje", "daqui a 5 dias" */
export function relativeDays(days: number): string {
  if (days === 0) return 'hoje'
  if (days === 1) return 'amanhã'
  if (days === -1) return 'ontem'
  return days > 0 ? `daqui a ${days} dias` : `há ${Math.abs(days)} dias`
}

/** Idade em anos completos. */
export function ageOn(birthISO: string, todayIso: string): number {
  const [by, bm, bd] = birthISO.split('-').map(Number)
  const [ty, tm, td] = todayIso.split('-').map(Number)
  let age = ty - by
  if (tm < bm || (tm === bm && td < bd)) age--
  return age
}

/** Próximo aniversário (data ISO) a partir de hoje. */
export function nextBirthday(birthISO: string, todayIso: string): string {
  const [, bm, bd] = birthISO.split('-').map(Number)
  const ty = Number(todayIso.slice(0, 4))
  let candidate = `${ty}-${pad(bm)}-${pad(bm === 2 && bd === 29 ? 28 : bd)}`
  if (candidate < todayIso) candidate = `${ty + 1}-${pad(bm)}-${pad(bm === 2 && bd === 29 ? 28 : bd)}`
  return candidate
}
