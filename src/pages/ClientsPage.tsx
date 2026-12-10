import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Search, UserPlus, Users } from 'lucide-react'
import { useClients, useTreatments } from '@/data/hooks'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { MAINTENANCE_STATUS, type MaintenanceStatus } from '@/domain/maintenance'
import { normalizeSearch } from '@/lib/format'
import { formatPhone } from '@/lib/phone'
import { daysBetween, formatDate } from '@/lib/dates'
import { Avatar, Badge, Card, EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Form'
import { useQuickActions } from '@/components/quickActionsContext'

type View = 'ativas' | 'arquivadas'
type Sort = 'nome' | 'ultima' | 'registo'

export default function ClientsPage() {
  const { data: clients = [], isLoading } = useClients()
  const { data: treatments = [] } = useTreatments()
  const { rows, today } = useMaintenanceRows()
  const qa = useQuickActions()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [view, setView] = useState<View>('ativas')
  const [sort, setSort] = useState<Sort>('nome')

  const lastVisit = useMemo(() => {
    const m = new Map<string, string>()
    for (const t of treatments) if (t.status === 'completed' && (!m.get(t.client_id) || t.performed_on > m.get(t.client_id)!)) m.set(t.client_id, t.performed_on)
    return m
  }, [treatments])

  const worstStatus = useMemo(() => {
    const m = new Map<string, MaintenanceStatus>()
    for (const r of rows) {
      const cur = m.get(r.clientId)
      if (!cur || MAINTENANCE_STATUS[r.result.status].order < MAINTENANCE_STATUS[cur].order) m.set(r.clientId, r.result.status)
    }
    return m
  }, [rows])

  const list = useMemo(() => {
    const term = normalizeSearch(q)
    const digits = q.replace(/\D/g, '')
    const filtered = clients.filter((c) => {
      if (view === 'ativas' ? c.archived_at : !c.archived_at) return false
      if (!term) return true
      return normalizeSearch(c.full_name).includes(term) || (digits.length >= 3 && (c.phone ?? '').includes(digits)) || normalizeSearch(c.instagram ?? '').includes(term)
    })
    return filtered.sort((a, b) => {
      if (sort === 'ultima') return (lastVisit.get(b.id) ?? '').localeCompare(lastVisit.get(a.id) ?? '')
      if (sort === 'registo') return b.registered_on.localeCompare(a.registered_on)
      return a.full_name.localeCompare(b.full_name, 'pt')
    })
  }, [clients, q, view, sort, lastVisit])

  if (isLoading) return <PageLoader />

  const activeCount = clients.filter((c) => !c.archived_at).length

  return (
    <div>
      <PageHeader
        title="Clientes"
        subtitle={`${activeCount} clientes ativas`}
        actions={<Button icon={<UserPlus className="size-4" />} onClick={() => qa.openClient({ onSaved: (c) => navigate(`/clientes/${c.id}`) })}>Adicionar cliente</Button>}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input className="h-11" placeholder="Pesquisar por nome, telefone ou Instagram" leading={<Search className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar clientes" fieldClassName="flex-1" />
        <div className="flex min-w-0 items-center gap-2">
          <Segmented size="sm" className="shrink-0" value={view} onChange={setView} options={[{ value: 'ativas', label: 'Ativas' }, { value: 'arquivadas', label: 'Arquivadas' }]} />
          <Select aria-label="Ordenar" fieldClassName="min-w-0 flex-1 sm:flex-none" className="h-10 rounded-full text-sm sm:w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="nome">Nome</option>
            <option value="ultima">Última visita</option>
            <option value="registo">Registo recente</option>
          </Select>
        </div>
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="size-6" />}
            title={q ? 'Nenhuma cliente encontrada' : view === 'ativas' ? 'Ainda não há clientes' : 'Sem clientes arquivadas'}
            description={q ? 'Experimente outro nome ou número.' : view === 'ativas' ? 'Adicione a primeira cliente para começar o histórico.' : undefined}
            action={!q && view === 'ativas' ? <Button onClick={() => qa.openClient({ onSaved: (c) => navigate(`/clientes/${c.id}`) })}>Adicionar cliente</Button> : undefined}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line/60">
            {list.map((c) => {
              const last = lastVisit.get(c.id)
              const status = worstStatus.get(c.id)
              return (
                <li key={c.id}>
                  <Link to={`/clientes/${c.id}`} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-sand/50 sm:px-5">
                    <Avatar name={c.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{c.full_name}</p>
                      <p className="truncate text-[13px] text-ink-faint">
                        {c.phone ? formatPhone(c.phone) : 'Sem telefone'}
                        {last ? (
                          <>
                            <span className="sm:hidden"> · há {daysBetween(last, today)} dias</span>
                            <span className="max-sm:hidden"> · última visita {formatDate(last)} ({daysBetween(last, today)} dias)</span>
                          </>
                        ) : ' · sem atendimentos'}
                      </p>
                    </div>
                    {status && status !== 'em_dia' && <Badge tone={MAINTENANCE_STATUS[status].tone} className="shrink-0">{MAINTENANCE_STATUS[status].label}</Badge>}
                    <ChevronRight className="size-4 shrink-0 text-ink-faint" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
