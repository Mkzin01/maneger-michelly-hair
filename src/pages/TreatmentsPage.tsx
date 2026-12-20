import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { History, Plus, Scissors } from 'lucide-react'
import { useClients, useServices, useTreatments } from '@/data/hooks'
import { endOfMonth, formatDateLong, startOfMonth, todayISO } from '@/lib/dates'
import { formatEuro, round2 } from '@/lib/format'
import { Avatar, Badge, Card, EmptyState, PageHeader, PageLoader, Stat } from '@/components/ui/misc'
import { ButtonLink } from '@/components/ui/Button'
import { Select } from '@/components/ui/Form'
import { MonthNav } from '@/components/MonthNav'

export default function TreatmentsPage() {
  const { data: treatments = [], isLoading } = useTreatments()
  const { data: clients = [] } = useClients()
  const { data: services = [] } = useServices()
  const [month, setMonth] = useState(startOfMonth(todayISO()))
  const [serviceId, setServiceId] = useState('')

  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, c.full_name])), [clients])
  const list = useMemo(
    () => treatments.filter((t) => t.performed_on >= month && t.performed_on <= endOfMonth(month) && (!serviceId || t.service_id === serviceId)),
    [treatments, month, serviceId],
  )
  const done = list.filter((t) => t.status === 'completed')
  const revenue = round2(done.reduce((s, t) => s + Number(t.final_price), 0))
  const costs = round2(done.reduce((s, t) => s + Number(t.products_cost), 0))

  const groups = useMemo(() => {
    const m = new Map<string, typeof list>()
    for (const t of list) m.set(t.performed_on, [...(m.get(t.performed_on) ?? []), t])
    return [...m.entries()]
  }, [list])

  if (isLoading) return <PageLoader />

  return (
    <div>
      <PageHeader title="Atendimentos" subtitle="Histórico de serviços realizados" actions={<><ButtonLink to="/atendimentos/ja-feitos" variant="secondary" icon={<History className="size-4" />}>Já feitos</ButtonLink><ButtonLink to="/atendimentos/novo" icon={<Plus className="size-4" />}>Novo atendimento</ButtonLink></>} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <MonthNav month={month} onChange={setMonth} />
        <Select aria-label="Filtrar por serviço" className="h-10 w-auto rounded-full text-sm" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
          <option value="">Todos os serviços</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Valor cobrado" value={formatEuro(revenue)} />
        <Stat label="Custos diretos" value={formatEuro(costs)} />
        <Stat label="Concluídos" value={done.length} className="col-span-2 sm:col-span-1" />
      </div>
      {groups.length === 0 ? (
        <Card><EmptyState icon={<Scissors className="size-6" />} title="Sem atendimentos neste período" action={<ButtonLink to="/atendimentos/novo">Registar atendimento</ButtonLink>} /></Card>
      ) : (
        <div className="space-y-5">
          {groups.map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 px-1 font-sans text-[13px] font-medium tracking-normal text-ink-faint first-letter:uppercase">{formatDateLong(day)}</h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line/60">
                  {items.map((t) => (
                    <li key={t.id}>
                      <Link to={`/atendimentos/${t.id}/editar`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-sand/50 sm:px-5">
                        <Avatar name={clientName.get(t.client_id) ?? '?'} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-medium">{clientName.get(t.client_id) ?? 'Cliente'}</p>
                          <p className="truncate text-[13px] text-ink-faint">{t.service_name}{Number(t.products_cost) > 0 ? ` · custo ${formatEuro(t.products_cost)}` : ''}</p>
                        </div>
                        {t.status !== 'completed' && <Badge tone="muted">{t.status === 'cancelled' ? 'Cancelado' : 'Falta'}</Badge>}
                        <span className="tabular text-[15px] font-semibold">{formatEuro(t.final_price)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
