import { addDays, startOfMonth, startOfWeek, endOfMonth } from '@/lib/dates'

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
