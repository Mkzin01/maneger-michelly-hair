import { db } from './supabase'
import { todayISO } from './dates'
import type { Client } from './types'

export function downloadFile(filename: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type: `${type};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()

async function q<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await p
  if (error) throw error
  return data as T
}

/** RGPD — direito de acesso/portabilidade: todos os dados de uma cliente em JSON. */
export async function exportClientData(clientId: string) {
  const { data: client, error } = await db().from('clients').select('*').eq('id', clientId).single()
  if (error || !client) throw error ?? new Error('Cliente não encontrada')
  const [treatments, appointments, payments, contacts, consents, photos, reminders] = await Promise.all([
    q(db().from('treatments').select('*, products:treatment_products(*)').eq('client_id', clientId).order('performed_on')),
    q(db().from('appointments').select('*').eq('client_id', clientId).order('starts_at')),
    q(db().from('payments').select('*').eq('client_id', clientId).order('paid_on')),
    q(db().from('contact_history').select('*').eq('client_id', clientId).order('created_at')),
    q(db().from('consent_records').select('*').eq('client_id', clientId).order('recorded_at')),
    q(db().from('client_photos').select('id, kind, taken_on, caption, treatment_id, created_at').eq('client_id', clientId)),
    q(db().from('maintenance_reminders').select('*').eq('client_id', clientId)),
  ])
  const payload = {
    exported_at: new Date().toISOString(),
    note: 'Exportação de dados pessoais (RGPD, art.º 15.º e 20.º). As fotografias são entregues à parte, mediante pedido.',
    client,
    treatments,
    appointments,
    payments,
    contact_history: contacts,
    consent_records: consents,
    photos,
    maintenance: reminders,
  }
  downloadFile(`dados-${slug((client as Client).full_name)}-${todayISO()}.json`, JSON.stringify(payload, null, 2))
}

const BACKUP_TABLES = [
  'profiles', 'clients', 'consent_records', 'services', 'service_maintenance_rules', 'products', 'appointments',
  'treatments', 'treatment_products', 'maintenance_reminders', 'payments', 'expenses', 'contact_history', 'client_photos',
] as const

/** Cópia de segurança completa (JSON) de todas as tabelas da conta. */
export async function exportBackup() {
  const out: Record<string, unknown[]> = {}
  for (const table of BACKUP_TABLES) {
    const rows: unknown[] = []
    for (let page = 0; ; page++) {
      const data = await q(db().from(table).select('*').range(page * 1000, page * 1000 + 999))
      rows.push(...(data as unknown[]))
      if ((data as unknown[]).length < 1000) break
    }
    out[table] = rows
  }
  downloadFile(
    `michelly-hair-backup-${todayISO()}.json`,
    JSON.stringify({ exported_at: new Date().toISOString(), version: 1, tables: out }, null, 2),
  )
}

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV com separador ";" (compatível com Excel em Portugal). */
export function toCSV(rows: Record<string, unknown>[], columns: { key: string; label: string }[]): string {
  const head = columns.map((c) => csvCell(c.label)).join(';')
  const body = rows.map((r) => columns.map((c) => csvCell(r[c.key])).join(';'))
  return '﻿' + [head, ...body].join('\n')
}
