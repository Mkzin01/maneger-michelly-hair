import { describe, expect, it } from 'vitest'
import { computeRecovery } from './recovery'

describe('computeRecovery', () => {
  const contacts = [
    { id: 'k1', client_id: 'c1', status: 'contactada', contacted_at: '2026-11-10T10:00:00Z' },
    { id: 'k2', client_id: 'c2', status: 'sem_interesse', contacted_at: '2026-11-12T10:00:00Z' },
    { id: 'k3', client_id: 'c3', status: 'por_contactar', contacted_at: null },
    { id: 'k4', client_id: 'c4', status: 'marcou', contacted_at: '2026-11-20T23:30:00Z' },
  ]
  const treatments = [
    { client_id: 'c1', performed_on: '2026-11-20', status: 'completed' },
    { client_id: 'c2', performed_on: '2026-11-01', status: 'completed' },
    { client_id: 'c3', performed_on: '2026-11-25', status: 'completed' },
    { client_id: 'c4', performed_on: '2026-11-21', status: 'cancelled' },
  ]

  it('recuperada = atendimento concluído após contacto confirmado', () => {
    const r = computeRecovery(contacts, treatments)
    expect(r.contactedClients).toBe(3)
    expect(r.recoveredClients).toBe(1)
    expect(r.rate).toBeCloseTo(1 / 3)
    expect(r.recoveredContacts.get('k1')).toBe('2026-11-20')
    expect(r.recoveredClientIds.has('c2')).toBe(false) // atendimento antes do contacto
    expect(r.recoveredClientIds.has('c3')).toBe(false) // contacto não realizado
    expect(r.recoveredClientIds.has('c4')).toBe(false) // atendimento cancelado
  })

  it('usa a data de Lisboa do contacto (23:30 UTC no verão = dia seguinte)', () => {
    const r = computeRecovery(
      [{ id: 'k', client_id: 'c', status: 'contactada', contacted_at: '2026-07-10T23:30:00Z' }],
      [{ client_id: 'c', performed_on: '2026-07-11', status: 'completed' }],
    )
    expect(r.recoveredClients).toBe(1)
  })

  it('filtra por período do contacto', () => {
    const r = computeRecovery(contacts, treatments, { from: '2026-11-15', to: '2026-11-30' })
    expect(r.contactedClients).toBe(1)
    expect(r.rate).toBe(0)
  })

  it('sem contactos a taxa é nula', () => {
    expect(computeRecovery([], treatments).rate).toBeNull()
  })
})
