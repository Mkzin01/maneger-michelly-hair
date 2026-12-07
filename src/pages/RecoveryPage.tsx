import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { HeartHandshake, MessageCircleHeart, Plus } from 'lucide-react'
import { useAppointments, useClients, useContacts, useTreatments } from '@/data/hooks'
import { computeRecovery } from '@/domain/recovery'
import { CONTACT_CHANNEL, CONTACT_REASON, CONTACT_STATUS, type ContactStatus } from '@/domain/constants'
import { addDays, daysBetween, formatDate, formatDateTime, todayISO } from '@/lib/dates'
import { formatPercent } from '@/lib/format'
import { Avatar, Badge, Card, CardHeader, EmptyState, PageHeader, PageLoader, Segmented, Stat } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { useQuickActions } from '@/components/quickActionsContext'

type Period = '30' | '90' | '365' | 'tudo'

export default function RecoveryPage() {
  const today = todayISO()
  const { data: contacts = [], isLoading } = useContacts()
  const { data: treatments = [] } = useTreatments()
  const { data: clients = [] } = useClients()
  const { data: appointments = [] } = useAppointments()
  const qa = useQuickActions()
  const [period, setPeriod] = useState<Period>('90')
  const [statusFilter, setStatusFilter] = useState<ContactStatus | 'todos'>('todos')
  const [inactiveDays, setInactiveDays] = useState(90)

  const range = period === 'tudo' ? undefined : { from: addDays(today, -Number(period)), to: today }
  const recovery = useMemo(() => computeRecovery(contacts, treatments, range), [contacts, treatments, range?.from]) // eslint-disable-line react-hooks/exhaustive-deps
  const clientName = new Map(clients.map((c) => [c.id, c.full_name]))

  const inPeriod = contacts.filter((c) => {
    const d = (c.contacted_at ?? c.created_at).slice(0, 10)
    return !range || (d >= range.from && d <= range.to)
  })
  const byStatus = (Object.keys(CONTACT_STATUS) as ContactStatus[]).map((s) => ({ s, n: inPeriod.filter((c) => c.status === s).length }))
  const list = inPeriod.filter((c) => statusFilter === 'todos' || c.status === statusFilter)

  // Clientes inativas: sem atendimento há mais de N dias e sem marcação futura.
  const inactive = useMemo(() => {
    const last = new Map<string, string>()
    for (const t of treatments) if (t.status === 'completed' && (!last.get(t.client_id) || t.performed_on > last.get(t.client_id)!)) last.set(t.client_id, t.performed_on)
    const now = new Date().toISOString()
    const booked = new Set(appointments.filter((a) => a.starts_at >= now && (a.status === 'scheduled' || a.status === 'confirmed')).map((a) => a.client_id))
    const lastContact = new Map<string, string>()
    for (const c of contacts) if (c.contacted_at && (!lastContact.get(c.client_id) || c.contacted_at > lastContact.get(c.client_id)!)) lastContact.set(c.client_id, c.contacted_at)
    return clients
      .filter((c) => !c.archived_at && !c.anonymized_at && last.has(c.id) && !booked.has(c.id) && daysBetween(last.get(c.id)!, today) > inactiveDays)
      .map((c) => ({ c, last: last.get(c.id)!, days: daysBetween(last.get(c.id)!, today), contactedAt: lastContact.get(c.id) }))
      .sort((a, b) => b.days - a.days)
  }, [clients, treatments, appointments, contacts, today, inactiveDays])

  if (isLoading) return <PageLoader />

  return (
    <div>
      <PageHeader
        eyebrow="Fidelização"
        title="Recuperação de clientes"
        subtitle="Uma cliente é considerada recuperada quando realiza um novo atendimento depois de um contacto registado."
        actions={<Button icon={<Plus className="size-4" />} variant="secondary" onClick={() => qa.openContact()}>Registar contacto</Button>}
      />
      <Segmented className="mb-5 w-fit" size="sm" value={period} onChange={setPeriod} options={[{ value: '30', label: '30 dias' }, { value: '90', label: '90 dias' }, { value: '365', label: '12 meses' }, { value: 'tudo', label: 'Sempre' }]} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="accent" label="Taxa de recuperação" value={recovery.rate !== null ? formatPercent(recovery.rate) : '—'} hint="Recuperadas ÷ clientes contactadas" />
        <Stat label="Clientes recuperadas" value={recovery.recoveredClients} icon={<HeartHandshake className="size-4" />} />
        <Stat label="Clientes contactadas" value={recovery.contactedClients} />
        <Stat label="Marcaram atendimento" value={byStatus.find((x) => x.s === 'marcou')?.n ?? 0} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Histórico de contactos" />
          <div className="px-5 pb-3">
            <Segmented size="sm" value={statusFilter} onChange={setStatusFilter} options={[{ value: 'todos', label: 'Todos', count: inPeriod.length }, ...byStatus.map(({ s, n }) => ({ value: s, label: CONTACT_STATUS[s].label, count: n }))]} />
          </div>
          {list.length === 0 ? <EmptyState title="Sem contactos" description="Os contactos registados a partir das mensagens aparecem aqui." className="py-8" /> : (
            <ul className="divide-y divide-line/60">
              {list.map((c) => {
                const recoveredOn = recovery.recoveredContacts.get(c.id)
                return (
                  <li key={c.id}>
                    <button onClick={() => qa.openContact({ contact: c })} className="flex w-full items-start gap-3 px-5 py-3.5 text-left hover:bg-sand/40">
                      <Avatar name={clientName.get(c.client_id) ?? '?'} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">{clientName.get(c.client_id) ?? 'Cliente'}</p>
                        <p className="text-[13px] text-ink-faint">
                          {c.contacted_at ? formatDateTime(c.contacted_at) : 'Por contactar'} · {CONTACT_CHANNEL[c.channel as keyof typeof CONTACT_CHANNEL]} · {CONTACT_REASON[c.reason as keyof typeof CONTACT_REASON]}
                        </p>
                        {c.response && <p className="mt-1 line-clamp-1 text-sm text-ink-soft">“{c.response}”</p>}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge tone={CONTACT_STATUS[c.status as ContactStatus].tone}>{CONTACT_STATUS[c.status as ContactStatus].label}</Badge>
                        {recoveredOn && <Badge tone="success">Regressou {formatDate(recoveredOn)}</Badge>}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Clientes inativas"
            subtitle="Sem atendimento recente e sem marcação"
            action={
              <select aria-label="Dias sem atendimento" className="rounded-full border border-line bg-white px-3 py-1.5 text-sm" value={inactiveDays} onChange={(e) => setInactiveDays(Number(e.target.value))}>
                <option value={60}>+60 dias</option>
                <option value={90}>+90 dias</option>
                <option value={180}>+6 meses</option>
                <option value={365}>+1 ano</option>
              </select>
            }
          />
          {inactive.length === 0 ? <p className="px-5 pb-5 text-sm text-ink-faint">Nenhuma cliente inativa neste critério.</p> : (
            <ul className="space-y-1 px-3 pb-3">
              {inactive.slice(0, 30).map(({ c, last, days, contactedAt }) => (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-sand/40">
                  <Link to={`/clientes/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={c.full_name} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{c.full_name}</span>
                      <span className="block text-xs text-ink-faint">{days} dias · {formatDate(last)}{contactedAt ? ` · contactada ${formatDate(contactedAt.slice(0, 10))}` : ''}</span>
                    </span>
                  </Link>
                  <button onClick={() => qa.openMessage({ clientId: c.id })} className="rounded-full p-2 text-rose-700 hover:bg-rose-50" aria-label={`Mensagem para ${c.full_name}`}>
                    <MessageCircleHeart className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
