import { describe, expect, it } from 'vitest'
import { buildMaintenanceRows, computeMaintenance, countClientsToContact, groupByClient } from './maintenance'

const retoque = { enabled: true, min_days: 30, recommended_days: 35, max_days: 45, requires_evaluation: false }

describe('computeMaintenance', () => {
  it('exemplo do enunciado: Ana Silva, retoque, 35 dias, 36 decorridos → prevista', () => {
    const r = computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-12-07', rule: retoque })!
    expect(r.daysSince).toBe(36)
    expect(r.intervalDays).toBe(35)
    expect(r.dueOn).toBe('2026-12-06')
    expect(r.daysRemaining).toBe(-1)
    expect(r.status).toBe('prevista')
    expect(r.source).toBe('servico')
  })

  it('em dia quando faltam mais de 7 dias', () => {
    const r = computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-11-20', rule: retoque })!
    expect(r.daysRemaining).toBe(16)
    expect(r.status).toBe('em_dia')
  })

  it('aproximando-se quando faltam até 7 dias (inclusive)', () => {
    expect(computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-11-29', rule: retoque })!.status).toBe('aproximando')
    expect(computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-11-28', rule: retoque })!.status).toBe('em_dia')
  })

  it('janela de aproximação configurável', () => {
    const r = computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-11-20', rule: retoque, approachingWindowDays: 20 })!
    expect(r.status).toBe('aproximando')
  })

  it('prevista no próprio dia e até ao fim da tolerância (máx. 45 dias)', () => {
    expect(computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-12-06', rule: retoque })!.status).toBe('prevista')
    expect(computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-12-16', rule: retoque })!.status).toBe('prevista')
  })

  it('atrasada depois do período recomendado', () => {
    const r = computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-12-17', rule: retoque })!
    expect(r.lateAfterOn).toBe('2026-12-16')
    expect(r.status).toBe('atrasada')
  })

  it('intervalo individual da cliente tem prioridade sobre o do serviço', () => {
    const r = computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-12-07', rule: retoque, customIntervalDays: 50 })!
    expect(r.intervalDays).toBe(50)
    expect(r.dueOn).toBe('2026-12-21')
    expect(r.source).toBe('individual')
    expect(r.status).toBe('em_dia')
  })

  it('data indicada no atendimento tem prioridade máxima', () => {
    const r = computeMaintenance({
      lastTreatmentOn: '2026-11-01', today: '2026-12-07', rule: retoque, customIntervalDays: 50, plannedNextOn: '2026-12-10',
    })!
    expect(r.source).toBe('atendimento')
    expect(r.intervalDays).toBe(39)
    expect(r.status).toBe('aproximando')
  })

  it('serviço sem acompanhamento não gera previsão', () => {
    expect(computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-12-07', rule: { ...retoque, enabled: false } })).toBeNull()
  })

  it('tolerância por omissão quando não existe regra', () => {
    const r = computeMaintenance({ lastTreatmentOn: '2026-11-01', today: '2026-12-09', rule: null, customIntervalDays: 30 })!
    expect(r.toleranceDays).toBe(7)
    expect(r.status).toBe('atrasada')
  })

  it('atravessa mudança de ano e anos bissextos', () => {
    const r = computeMaintenance({ lastTreatmentOn: '2027-12-20', today: '2028-03-01', rule: retoque })!
    expect(r.daysSince).toBe(72)
  })
})

describe('buildMaintenanceRows', () => {
  const base = {
    today: '2026-12-07',
    clients: [
      { id: 'c1', full_name: 'Ana Silva', phone: '+351912345678', marketing_consent: true, archived_at: null, anonymized_at: null },
      { id: 'c2', full_name: 'Sofia', phone: null, marketing_consent: false, archived_at: null, anonymized_at: null },
      { id: 'c3', full_name: 'Arquivada', phone: null, marketing_consent: true, archived_at: '2026-01-01', anonymized_at: null },
    ],
    services: [
      { id: 's1', name: 'Retoque de raiz', category: 'retoque_raiz' },
      { id: 's2', name: 'Hidratação', category: 'hidratacao' },
    ],
    rules: [
      { service_id: 's1', ...retoque },
      { service_id: 's2', enabled: true, min_days: 15, recommended_days: 21, max_days: 30, requires_evaluation: false },
    ],
  }
  const reminder = (id: string, client_id: string, service_id: string, last: string, extra = {}) => ({
    id, client_id, service_id, last_treatment_on: last, custom_interval_days: null, planned_next_on: null,
    snoozed_until: null, dismissed: false, ...extra,
  })

  it('calcula ciclos independentes por serviço para a mesma cliente', () => {
    const rows = buildMaintenanceRows({
      ...base,
      reminders: [reminder('r1', 'c1', 's1', '2026-11-01'), reminder('r2', 'c1', 's2', '2026-12-01')],
      upcomingAppointments: [],
      contacts: [],
    })
    expect(rows).toHaveLength(2)
    expect(rows.find((r) => r.serviceId === 's1')!.result.status).toBe('prevista')
    expect(rows.find((r) => r.serviceId === 's2')!.result.status).toBe('em_dia')
  })

  it('ignora clientes arquivadas, ciclos dispensados e ordena por urgência', () => {
    const rows = buildMaintenanceRows({
      ...base,
      reminders: [
        reminder('r1', 'c1', 's2', '2026-12-01'),
        reminder('r2', 'c2', 's1', '2026-09-01'),
        reminder('r3', 'c3', 's1', '2026-09-01'),
        reminder('r4', 'c1', 's1', '2026-09-01', { dismissed: true }),
      ],
      upcomingAppointments: [],
      contacts: [],
    })
    expect(rows.map((r) => r.reminderId)).toEqual(['r2', 'r1'])
    expect(rows[0].result.status).toBe('atrasada')
  })

  it('não precisa de contacto se já tiver marcação futura ou estiver adiada', () => {
    const rows = buildMaintenanceRows({
      ...base,
      reminders: [reminder('r1', 'c1', 's1', '2026-11-01'), reminder('r2', 'c2', 's1', '2026-11-01', { snoozed_until: '2026-12-20' })],
      upcomingAppointments: [{ client_id: 'c1', starts_at: '2026-12-10T10:00:00Z', service_id: 's1' }],
      contacts: [],
    })
    expect(rows.find((r) => r.clientId === 'c1')!.needsContact).toBe(false)
    expect(rows.find((r) => r.clientId === 'c1')!.nextAppointmentAt).toBe('2026-12-10T10:00:00Z')
    expect(rows.find((r) => r.clientId === 'c2')!.needsContact).toBe(false)
  })

  it('identifica contacto já realizado neste ciclo', () => {
    const rows = buildMaintenanceRows({
      ...base,
      reminders: [reminder('r1', 'c1', 's1', '2026-11-01')],
      upcomingAppointments: [],
      contacts: [
        { client_id: 'c1', service_id: 's1', contacted_at: '2026-12-05T10:00:00Z', status: 'contactada' },
        { client_id: 'c1', service_id: null, contacted_at: null, status: 'por_contactar' },
      ],
    })
    expect(rows[0].contactedThisCycle).toBe(true)
    expect(rows[0].lastContactStatus).toBe('contactada')
    expect(rows[0].needsContact).toBe(true)
  })

  it('agrupa os ciclos por cliente, do mais urgente para o menos urgente', () => {
    const rows = buildMaintenanceRows({
      ...base,
      reminders: [
        reminder('r1', 'c1', 's2', '2026-11-14'),
        reminder('r2', 'c2', 's1', '2026-11-01'),
        reminder('r3', 'c1', 's1', '2026-09-01'),
      ],
      upcomingAppointments: [],
      contacts: [{ client_id: 'c1', service_id: 's1', contacted_at: '2026-12-05T10:00:00Z', status: 'contactada' }],
    })
    const groups = groupByClient(rows)
    expect(groups.map((g) => g.clientId)).toEqual(['c1', 'c2'])
    expect(groups[0].rows.map((r) => r.reminderId)).toEqual(['r3', 'r1'])
    expect(groups[0].worst.result.status).toBe('atrasada')
    // Só um dos ciclos foi contactado → o grupo ainda não está contactado
    expect(groups[0].contactedThisCycle).toBe(false)
    expect(countClientsToContact(rows)).toBe(2)
  })
})
