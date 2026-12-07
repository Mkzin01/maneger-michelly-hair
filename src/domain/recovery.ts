import { toLisbonDate } from '@/lib/dates'

/**
 * Recuperação de clientes: uma cliente é considerada "recuperada" quando
 * realizou um novo atendimento concluído depois de um contacto registado
 * (e confirmado) pela Michelly.
 */
export interface ContactLike {
  id: string
  client_id: string
  status: string
  contacted_at: string | null
}
export interface TreatmentDateLike {
  client_id: string
  performed_on: string
  status: string
}

export interface RecoveryResult {
  contactedClients: number
  recoveredClients: number
  rate: number | null
  /** id do contacto → data do atendimento que levou à recuperação */
  recoveredContacts: Map<string, string>
  recoveredClientIds: Set<string>
}

export function computeRecovery(
  contacts: ContactLike[],
  treatments: TreatmentDateLike[],
  range?: { from: string; to: string },
): RecoveryResult {
  const done = contacts.filter((c) => c.contacted_at && c.status !== 'por_contactar')
  const relevant = range
    ? done.filter((c) => {
        const d = toLisbonDate(new Date(c.contacted_at!))
        return d >= range.from && d <= range.to
      })
    : done

  const byClient = new Map<string, string[]>()
  for (const t of treatments) {
    if (t.status !== 'completed') continue
    const list = byClient.get(t.client_id) ?? []
    list.push(t.performed_on)
    byClient.set(t.client_id, list)
  }

  const recoveredContacts = new Map<string, string>()
  const contactedClientIds = new Set<string>()
  const recoveredClientIds = new Set<string>()

  for (const c of relevant) {
    contactedClientIds.add(c.client_id)
    const contactDay = toLisbonDate(new Date(c.contacted_at!))
    const after = (byClient.get(c.client_id) ?? []).filter((d) => d >= contactDay).sort()
    if (after.length) {
      recoveredContacts.set(c.id, after[0])
      recoveredClientIds.add(c.client_id)
    }
  }

  return {
    contactedClients: contactedClientIds.size,
    recoveredClients: recoveredClientIds.size,
    rate: contactedClientIds.size ? recoveredClientIds.size / contactedClientIds.size : null,
    recoveredContacts,
    recoveredClientIds,
  }
}
