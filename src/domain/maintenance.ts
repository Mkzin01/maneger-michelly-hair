import { addDays, daysBetween } from '@/lib/dates'

/**
 * Inteligência de manutenção.
 *
 * Para cada par (cliente, serviço) calcula, a partir do último atendimento
 * CONCLUÍDO, quantos dias passaram, quando é a próxima manutenção recomendada
 * e em que estado se encontra:
 *
 *  - em_dia       → ainda não chegou ao período recomendado
 *  - aproximando  → faltam até N dias (por omissão 7)
 *  - prevista     → chegou ao período recomendado (dentro da tolerância)
 *  - atrasada     → ultrapassou o período recomendado
 *
 * O "período recomendado" começa na data prevista e termina após a tolerância
 * do serviço (intervalo máximo − intervalo recomendado). Ex.: retoque de raiz
 * 30–45 dias, recomendado 35 → prevista do dia 35 ao 45, atrasada a partir do 46.
 *
 * Prioridade da previsão: data indicada no último atendimento > intervalo
 * individual da cliente > intervalo recomendado do serviço.
 */
export type MaintenanceStatus = 'em_dia' | 'aproximando' | 'prevista' | 'atrasada'

export const MAINTENANCE_STATUS: Record<MaintenanceStatus, { label: string; tone: string; order: number }> = {
  atrasada: { label: 'Atrasada', tone: 'danger', order: 0 },
  prevista: { label: 'Manutenção prevista', tone: 'warning', order: 1 },
  aproximando: { label: 'Aproximando-se', tone: 'info', order: 2 },
  em_dia: { label: 'Em dia', tone: 'success', order: 3 },
}

export interface RuleInput {
  enabled: boolean
  min_days: number
  recommended_days: number
  max_days: number
  requires_evaluation: boolean
}

export interface MaintenanceInput {
  lastTreatmentOn: string
  today: string
  rule: RuleInput | null
  customIntervalDays?: number | null
  plannedNextOn?: string | null
  approachingWindowDays?: number
}

export type IntervalSource = 'atendimento' | 'individual' | 'servico'

export interface MaintenanceResult {
  daysSince: number
  intervalDays: number
  dueOn: string
  lateAfterOn: string
  toleranceDays: number
  daysRemaining: number
  status: MaintenanceStatus
  source: IntervalSource
  requiresEvaluation: boolean
}

export const DEFAULT_TOLERANCE_DAYS = 7

export function computeMaintenance(input: MaintenanceInput): MaintenanceResult | null {
  const { lastTreatmentOn, today, rule } = input
  const window = input.approachingWindowDays ?? 7

  let intervalDays: number
  let source: IntervalSource
  let dueOn: string

  if (input.plannedNextOn && input.plannedNextOn > lastTreatmentOn) {
    dueOn = input.plannedNextOn
    intervalDays = daysBetween(lastTreatmentOn, dueOn)
    source = 'atendimento'
  } else if (input.customIntervalDays && input.customIntervalDays > 0) {
    intervalDays = input.customIntervalDays
    dueOn = addDays(lastTreatmentOn, intervalDays)
    source = 'individual'
  } else if (rule && rule.enabled) {
    intervalDays = rule.recommended_days
    dueOn = addDays(lastTreatmentOn, intervalDays)
    source = 'servico'
  } else {
    return null // serviço sem acompanhamento de manutenção
  }

  const toleranceDays = rule ? Math.max(rule.max_days - rule.recommended_days, 0) : DEFAULT_TOLERANCE_DAYS
  const lateAfterOn = addDays(dueOn, toleranceDays)
  const daysSince = daysBetween(lastTreatmentOn, today)
  const daysRemaining = daysBetween(today, dueOn)

  let status: MaintenanceStatus
  if (today > lateAfterOn) status = 'atrasada'
  else if (today >= dueOn) status = 'prevista'
  else if (daysRemaining <= window) status = 'aproximando'
  else status = 'em_dia'

  return {
    daysSince,
    intervalDays,
    dueOn,
    lateAfterOn,
    toleranceDays,
    daysRemaining,
    status,
    source,
    requiresEvaluation: rule?.requires_evaluation ?? false,
  }
}

// ----------------------------------------------------------------------------
// Lista de clientes para contactar
// ----------------------------------------------------------------------------

export interface MaintenanceListInput {
  today: string
  approachingWindowDays?: number
  clients: { id: string; full_name: string; phone: string | null; marketing_consent: boolean; archived_at: string | null; anonymized_at: string | null }[]
  reminders: {
    id: string
    client_id: string
    service_id: string
    last_treatment_on: string | null
    custom_interval_days: number | null
    planned_next_on: string | null
    snoozed_until: string | null
    dismissed: boolean
  }[]
  services: { id: string; name: string; category: string }[]
  rules: (RuleInput & { service_id: string })[]
  /** Marcações futuras ativas (para saber se a cliente já tem horário). */
  upcomingAppointments: { client_id: string; starts_at: string; service_id: string | null }[]
  /** Contactos realizados (com data). */
  contacts: { client_id: string; service_id: string | null; contacted_at: string | null; status: string }[]
}

export interface MaintenanceRow {
  reminderId: string
  clientId: string
  clientName: string
  phone: string | null
  marketingConsent: boolean
  serviceId: string
  serviceName: string
  serviceCategory: string
  lastTreatmentOn: string
  snoozedUntil: string | null
  customIntervalDays: number | null
  result: MaintenanceResult
  nextAppointmentAt: string | null
  lastContactAt: string | null
  lastContactStatus: string | null
  /** Precisa de contacto: estado aproximando/prevista/atrasada, sem marcação, sem adiamento. */
  needsContact: boolean
  /** Já foi contactada depois do último atendimento deste serviço. */
  contactedThisCycle: boolean
}

export function buildMaintenanceRows(input: MaintenanceListInput): MaintenanceRow[] {
  const clients = new Map(input.clients.map((c) => [c.id, c]))
  const services = new Map(input.services.map((s) => [s.id, s]))
  const rules = new Map(input.rules.map((r) => [r.service_id, r]))

  const nextAppt = new Map<string, string>()
  for (const a of input.upcomingAppointments) {
    const prev = nextAppt.get(a.client_id)
    if (!prev || a.starts_at < prev) nextAppt.set(a.client_id, a.starts_at)
  }

  const rows: MaintenanceRow[] = []
  for (const r of input.reminders) {
    if (r.dismissed || !r.last_treatment_on) continue
    const client = clients.get(r.client_id)
    const service = services.get(r.service_id)
    if (!client || !service || client.archived_at || client.anonymized_at) continue
    const rule = rules.get(r.service_id) ?? null
    if (rule && !rule.enabled && !r.custom_interval_days) continue

    const result = computeMaintenance({
      lastTreatmentOn: r.last_treatment_on,
      today: input.today,
      rule,
      customIntervalDays: r.custom_interval_days,
      plannedNextOn: r.planned_next_on,
      approachingWindowDays: input.approachingWindowDays,
    })
    if (!result) continue

    const clientContacts = input.contacts
      .filter((c) => c.client_id === r.client_id && c.contacted_at && c.status !== 'por_contactar')
      .sort((a, b) => (b.contacted_at! > a.contacted_at! ? 1 : -1))
    const last = clientContacts[0] ?? null
    const contactedThisCycle = clientContacts.some(
      (c) => c.contacted_at!.slice(0, 10) >= r.last_treatment_on! && (c.service_id === null || c.service_id === r.service_id),
    )
    const nextAppointmentAt = nextAppt.get(r.client_id) ?? null
    const snoozed = !!r.snoozed_until && r.snoozed_until > input.today

    rows.push({
      reminderId: r.id,
      clientId: client.id,
      clientName: client.full_name,
      phone: client.phone,
      marketingConsent: client.marketing_consent,
      serviceId: service.id,
      serviceName: service.name,
      serviceCategory: service.category,
      lastTreatmentOn: r.last_treatment_on,
      snoozedUntil: r.snoozed_until,
      customIntervalDays: r.custom_interval_days,
      result,
      nextAppointmentAt,
      lastContactAt: last?.contacted_at ?? null,
      lastContactStatus: last?.status ?? null,
      needsContact: result.status !== 'em_dia' && !nextAppointmentAt && !snoozed,
      contactedThisCycle,
    })
  }

  return rows.sort(
    (a, b) =>
      MAINTENANCE_STATUS[a.result.status].order - MAINTENANCE_STATUS[b.result.status].order ||
      a.result.daysRemaining - b.result.daysRemaining,
  )
}

export function intervalSourceLabel(source: IntervalSource): string {
  switch (source) {
    case 'atendimento':
      return 'Data indicada no atendimento'
    case 'individual':
      return 'Previsão individual da cliente'
    default:
      return 'Intervalo do serviço'
  }
}

/** Ciclos de manutenção de uma cliente agrupados (uma linha por cliente na lista). */
export interface ClientMaintenanceGroup {
  clientId: string
  clientName: string
  phone: string | null
  marketingConsent: boolean
  /** Ciclos da cliente, do mais urgente para o menos urgente. */
  rows: MaintenanceRow[]
  /** O ciclo mais urgente (define o estado mostrado). */
  worst: MaintenanceRow
  nextAppointmentAt: string | null
  lastContactAt: string | null
  /** Todos os ciclos listados já foram contactados depois do último atendimento. */
  contactedThisCycle: boolean
}

/** Agrupa as linhas por cliente, mantendo a ordem de urgência (as linhas já vêm ordenadas). */
export function groupByClient(rows: MaintenanceRow[]): ClientMaintenanceGroup[] {
  const groups = new Map<string, ClientMaintenanceGroup>()
  for (const r of rows) {
    const g = groups.get(r.clientId)
    if (g) {
      g.rows.push(r)
      // Ciclos em dia não contam para "já contactada".
      if (r.result.status !== 'em_dia') g.contactedThisCycle = g.contactedThisCycle && r.contactedThisCycle
    } else {
      groups.set(r.clientId, {
        clientId: r.clientId,
        clientName: r.clientName,
        phone: r.phone,
        marketingConsent: r.marketingConsent,
        rows: [r],
        worst: r,
        nextAppointmentAt: r.nextAppointmentAt,
        lastContactAt: r.lastContactAt,
        contactedThisCycle: r.contactedThisCycle,
      })
    }
  }
  return [...groups.values()]
}

/** Número de clientes (não de ciclos) que precisam de contacto e ainda não foram contactadas. */
export function countClientsToContact(rows: MaintenanceRow[]): number {
  return new Set(rows.filter((r) => r.needsContact && !r.contactedThisCycle).map((r) => r.clientId)).size
}
