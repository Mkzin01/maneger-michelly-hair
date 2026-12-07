import { describe, expect, it } from 'vitest'
import { findConflict, monthGrid, weekDays } from './agenda'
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
