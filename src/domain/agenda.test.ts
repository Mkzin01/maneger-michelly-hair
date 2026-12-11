import { describe, expect, it } from 'vitest'
import { confirmationState, currentAndNext, dayHourRange, findConflict, formatCountdown, lisbonMinutes, monthGrid, reminderState, weekDays, type AppointmentLike, formatDuration, freeSlots, minutesToTime } from './agenda'
import { lisbonToDate } from '@/lib/dates'

describe('agenda', () => {
  const existing = [
    { id: 'a1', starts_at: '2026-12-10T10:00:00Z', ends_at: '2026-12-10T11:00:00Z', status: 'scheduled' },
    { id: 'a2', starts_at: '2026-12-10T12:00:00Z', ends_at: '2026-12-10T13:00:00Z', status: 'cancelled' },
  ]
  it('deteta sobreposição com marcação ativa', () => {
    expect(findConflict(existing, { start: new Date('2026-12-10T10:30:00Z'), end: new Date('2026-12-10T11:30:00Z') })?.id).toBe('a1')
  })
  it('marcações contíguas não entram em conflito', () => {
    expect(findConflict(existing, { start: new Date('2026-12-10T11:00:00Z'), end: new Date('2026-12-10T12:00:00Z') })).toBeNull()
  })
  it('ignora canceladas e a própria marcação em edição', () => {
    expect(findConflict(existing, { start: new Date('2026-12-10T12:00:00Z'), end: new Date('2026-12-10T12:30:00Z') })).toBeNull()
    expect(findConflict(existing, { id: 'a1', start: new Date('2026-12-10T10:00:00Z'), end: new Date('2026-12-10T10:30:00Z') })).toBeNull()
  })
  it('semana começa à segunda-feira', () => {
    expect(weekDays('2026-12-10')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
  })
  it('grelha mensal cobre o mês inteiro', () => {
    const g = monthGrid('2026-12-15')
    expect(g[0][0]).toBe('2026-11-30')
    expect(g.flat()).toContain('2026-12-31')
  })
  it('hora de Lisboa converte corretamente no inverno e no verão', () => {
    expect(lisbonToDate('2026-12-10', '10:00').toISOString()).toBe('2026-12-10T10:00:00.000Z')
    expect(lisbonToDate('2026-07-10', '10:00').toISOString()).toBe('2026-07-10T09:00:00.000Z')
  })
})

describe('dia na agenda e mensagens da marcação', () => {
  const now = new Date('2026-12-10T14:00:00Z') // 14:00 em Lisboa (inverno)
  const at = (iso: string, extra: Partial<AppointmentLike> = {}): AppointmentLike => ({
    id: iso, starts_at: iso, ends_at: new Date(new Date(iso).getTime() + 3600000).toISOString(), status: 'scheduled', ...extra,
  })

  it('lembrete fica pendente nas 2 horas antes e deixa de estar depois de enviado ou começado', () => {
    expect(reminderState(at('2026-12-10T15:00:00Z'), now)).toBe('due')
    expect(reminderState(at('2026-12-10T15:59:00Z'), now)).toBe('due')
    expect(reminderState(at('2026-12-10T16:30:00Z'), now)).toBe('later')
    expect(reminderState(at('2026-12-10T13:30:00Z'), now)).toBe('none')
    expect(reminderState(at('2026-12-10T15:00:00Z', { reminder_sent_at: '2026-12-10T13:58:00Z' }), now)).toBe('sent')
    expect(reminderState(at('2026-12-10T15:00:00Z', { status: 'cancelled' }), now)).toBe('none')
  })

  it('confirmação pendente só para marcações ativas e futuras', () => {
    expect(confirmationState(at('2026-12-11T10:00:00Z'), now)).toBe('pending')
    expect(confirmationState(at('2026-12-11T10:00:00Z', { confirmation_sent_at: '2026-12-10T09:00:00Z' }), now)).toBe('sent')
    expect(confirmationState(at('2026-12-10T10:00:00Z'), now)).toBe('none')
    expect(confirmationState(at('2026-12-11T10:00:00Z', { status: 'no_show' }), now)).toBe('none')
  })

  it('identifica a marcação a decorrer e a seguinte', () => {
    const items = [at('2026-12-10T13:30:00Z'), at('2026-12-10T16:00:00Z'), at('2026-12-10T15:00:00Z', { status: 'cancelled' })]
    const { current, next } = currentAndNext(items, now)
    expect(current?.id).toBe('2026-12-10T13:30:00Z')
    expect(next?.id).toBe('2026-12-10T16:00:00Z')
  })

  it('grelha do dia usa o horário do salão e alarga com marcações fora de horas', () => {
    expect(dayHourRange([])).toEqual({ start: 8, end: 19 })
    expect(dayHourRange([at('2026-12-10T07:30:00Z'), at('2026-12-10T20:15:00Z')])).toEqual({ start: 7, end: 22 })
    expect(lisbonMinutes(new Date('2026-07-10T09:30:00Z'))).toBe(10 * 60 + 30) // verão: UTC+1
  })

  it('contagem decrescente legível', () => {
    expect(formatCountdown(0.4)).toBe('agora')
    expect(formatCountdown(25)).toBe('em 25 min')
    expect(formatCountdown(70)).toBe('em 1 h 10 min')
    expect(formatCountdown(120)).toBe('em 2 h')
  })
})

describe('períodos livres do dia', () => {
  // 18/12/2026 — Lisboa em UTC+0 no inverno
  const ap = (start: string, end: string, status = 'scheduled') => ({ starts_at: `2026-12-18T${start}:00Z`, ends_at: `2026-12-18T${end}:00Z`, status })
  const before = new Date('2026-12-10T12:00:00Z')

  it('entre as marcações, dentro do horário do salão', () => {
    const slots = freeSlots([ap('10:00', '11:30'), ap('14:00', '15:00'), ap('15:00', '15:45', 'cancelled')], '2026-12-18', before)
    expect(slots.map((s) => `${minutesToTime(s.start)}-${minutesToTime(s.end)}`)).toEqual(['08:00-10:00', '11:30-14:00', '15:00-19:00'])
  })

  it('ignora intervalos curtos, hoje começa na hora atual e dias passados não têm livres', () => {
    expect(freeSlots([ap('08:20', '18:50')], '2026-12-18', before)).toEqual([])
    const now = new Date('2026-12-18T13:05:00Z')
    expect(freeSlots([ap('14:00', '15:00')], '2026-12-18', now).map((s) => minutesToTime(s.start))).toEqual(['13:15', '15:00'])
    expect(freeSlots([], '2026-12-17', now)).toEqual([])
  })

  it('formata durações', () => {
    expect(formatDuration(45)).toBe('45 min')
    expect(formatDuration(60)).toBe('1 h')
    expect(formatDuration(210)).toBe('3 h 30')
  })
})
