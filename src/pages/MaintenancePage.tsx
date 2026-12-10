import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BellRing, CalendarCheck2, ChevronDown, MessageCircle, MessageCircleOff, PhoneOff, Settings2, UserRound } from 'lucide-react'
import { usePhotos, useReminders, useServices, useSignedUrls } from '@/data/hooks'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { MAINTENANCE_STATUS, groupByClient, intervalSourceLabel, type ClientMaintenanceGroup, type MaintenanceRow, type MaintenanceStatus } from '@/domain/maintenance'
import { ALL_SERVICES } from '@/domain/messages'
import { formatDate, formatDateTime, relativeDays } from '@/lib/dates'
import { Avatar, Badge, Card, EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui/misc'
import { Button, IconButton } from '@/components/ui/Button'
import { Select } from '@/components/ui/Form'
import { ReminderFormModal } from '@/components/forms/ReminderForm'
import { useQuickActions } from '@/components/quickActionsContext'
import { cn } from '@/lib/cn'

type StatusFilter = 'contactar' | MaintenanceStatus | 'todos'

export default function MaintenancePage() {
  const [params, setParams] = useSearchParams()
  const filter = (params.get('estado') as StatusFilter) ?? 'contactar'
  const setFilter = (f: StatusFilter) => setParams((p) => { p.set('estado', f); return p }, { replace: true })
  const [serviceId, setServiceId] = useState('')
  const [hideContacted, setHideContacted] = useState(false)
  const [editing, setEditing] = useState<MaintenanceRow | null>(null)

  const { rows, isLoading } = useMaintenanceRows()
  const { data: services = [] } = useServices()
  const { data: reminders = [] } = useReminders()
  const { data: photos = [] } = usePhotos()
  const qa = useQuickActions()

  // Contagens por cliente (uma cliente com dois serviços em falta conta uma vez).
  const counts = useMemo(() => {
    const sets = { contactar: new Set<string>(), atrasada: new Set<string>(), prevista: new Set<string>(), aproximando: new Set<string>(), em_dia: new Set<string>(), todos: new Set<string>() }
    for (const r of rows) {
      sets[r.result.status].add(r.clientId)
      sets.todos.add(r.clientId)
      if (r.needsContact) sets.contactar.add(r.clientId)
    }
    return Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.size])) as Record<keyof typeof sets, number>
  }, [rows])
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const toggle = (id: string) => setExpanded((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const list = useMemo(
    () =>
      rows.filter((r) => {
        if (filter === 'contactar' && !r.needsContact) return false
        if (filter !== 'contactar' && filter !== 'todos' && r.result.status !== filter) return false
        if (serviceId && r.serviceId !== serviceId) return false
        return true
      }),
    [rows, filter, serviceId],
  )
  const groups = useMemo(() => groupByClient(list).filter((g) => !(hideContacted && g.contactedThisCycle)), [list, hideContacted])

  // Fotografia mais recente de cada cliente listada (URL temporária).
  const photoByClient = useMemo(() => {
    const m = new Map<string, string>()
    const ids = new Set(list.map((r) => r.clientId))
    for (const p of photos) if (ids.has(p.client_id) && !m.has(p.client_id)) m.set(p.client_id, p.storage_path)
    return m
  }, [photos, list])
  const { data: urls = {} } = useSignedUrls([...photoByClient.values()])

  if (isLoading) return <PageLoader />

  return (
    <div>
      <PageHeader
        eyebrow="Inteligência de manutenção"
        title="Clientes para contactar"
        subtitle={<span className="max-sm:hidden">Calculado automaticamente todos os dias a partir do último atendimento concluído de cada serviço.</span>}
        actions={<Link to="/definicoes?sec=servicos" className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><Settings2 className="size-4" /> Intervalos</Link>}
      />

      <div className="mb-4 flex flex-col gap-3">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'contactar', label: 'Precisam de contacto', count: counts.contactar },
            { value: 'atrasada', label: 'Atrasadas', count: counts.atrasada },
            { value: 'prevista', label: 'Previstas', count: counts.prevista },
            { value: 'aproximando', label: 'Aproximando-se', count: counts.aproximando },
            { value: 'em_dia', label: 'Em dia', count: counts.em_dia },
            { value: 'todos', label: 'Todas', count: counts.todos },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label="Filtrar por serviço" className="h-10 w-auto rounded-full text-sm" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            <option value="">Todos os serviços</option>
            {services.filter((s) => s.rule?.enabled).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink-soft">
            <input type="checkbox" checked={hideContacted} onChange={(e) => setHideContacted(e.target.checked)} />
            Ocultar já contactadas neste ciclo
          </label>
        </div>
      </div>

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BellRing className="size-6" />}
            title={rows.length === 0 ? 'Sem ciclos de manutenção' : 'Nenhuma cliente neste filtro'}
            description={rows.length === 0 ? 'Os ciclos são criados automaticamente ao registar atendimentos concluídos.' : 'Excelente — nada pendente aqui.'}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line/60">
            {groups.map((g) => (
              <ClientGroupRow
                key={g.clientId}
                group={g}
                photo={photoByClient.get(g.clientId) ? urls[photoByClient.get(g.clientId)!] : null}
                open={expanded.has(g.clientId)}
                onToggle={() => toggle(g.clientId)}
                onMessage={() => {
                  const attention = g.rows.filter((r) => r.result.status !== 'em_dia')
                  qa.openMessage({ clientId: g.clientId, serviceId: attention.length > 1 ? ALL_SERVICES : (attention[0] ?? g.worst).serviceId })
                }}
                onAdjust={setEditing}
              />
            ))}
          </ul>
        </Card>
      )}
      <ReminderFormModal open={!!editing} onClose={() => setEditing(null)} row={editing} reminder={reminders.find((x) => x.id === editing?.reminderId) ?? null} />
    </div>
  )
}

/** Uma cliente por linha: estado mais urgente, serviços em falta e WhatsApp. Toque para ver os detalhes. */
function ClientGroupRow({
  group: g,
  photo,
  open,
  onToggle,
  onMessage,
  onAdjust,
}: {
  group: ClientMaintenanceGroup
  photo: string | null | undefined
  open: boolean
  onToggle: () => void
  onMessage: () => void
  onAdjust: (r: MaintenanceRow) => void
}) {
  const st = MAINTENANCE_STATUS[g.worst.result.status]
  const summary =
    g.rows.length === 1
      ? `${g.worst.serviceName} · há ${g.worst.result.daysSince} dias`
      : g.rows.map((r) => `${r.serviceName} (${r.result.daysSince} d)`).join(' · ')
  const canMessage = !!g.phone && g.marketingConsent
  return (
    <li className={cn(g.worst.result.status === 'atrasada' && 'bg-danger-soft/25')}>
      <div className="flex items-center gap-3 py-3 pr-3 pl-4 sm:pr-4 sm:pl-5">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Avatar name={g.clientName} src={photo} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-semibold">{g.clientName}</span>
            <span className="mt-0.5 flex min-w-0 items-center gap-2">
              <Badge tone={st.tone} dot className="shrink-0 px-2 text-[11px]">{g.worst.result.status === 'prevista' ? 'Prevista' : st.label}</Badge>
              <span className="truncate text-[13px] text-ink-soft">{summary}</span>
            </span>
            {(g.nextAppointmentAt || g.contactedThisCycle || !g.marketingConsent || !g.phone) && (
              <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px]">
                {g.nextAppointmentAt && <span className="inline-flex items-center gap-1 text-success"><CalendarCheck2 className="size-3.5" /> Marcada {formatDateTime(g.nextAppointmentAt)}</span>}
                {g.contactedThisCycle && g.lastContactAt && <span className="text-info">Contactada {formatDate(g.lastContactAt.slice(0, 10))}</span>}
                {!g.phone ? <span className="inline-flex items-center gap-1 text-warning"><PhoneOff className="size-3.5" /> Sem telefone</span>
                  : !g.marketingConsent && <span className="inline-flex items-center gap-1 text-warning"><MessageCircleOff className="size-3.5" /> Sem consentimento comercial</span>}
              </span>
            )}
          </span>
          <ChevronDown className={cn('size-4 shrink-0 text-ink-faint transition-transform', open && 'rotate-180')} />
        </button>
        <IconButton
          label={`WhatsApp a ${g.clientName}`}
          onClick={onMessage}
          className={cn(canMessage ? 'bg-[#25D366] text-white hover:bg-[#1fb257]' : 'bg-sand text-ink-soft')}
        >
          <MessageCircle className="size-5" />
        </IconButton>
      </div>
      {open && (
        <div className="animate-fade-in px-4 pb-4 sm:px-5">
          <ul className="grid gap-2">
            {g.rows.map((r) => (
              <li key={r.reminderId} className="rounded-2xl bg-sand/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[15px] font-semibold">{r.serviceName}</p>
                  <Badge tone={MAINTENANCE_STATUS[r.result.status].tone}>{MAINTENANCE_STATUS[r.result.status].label}</Badge>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-[11px] text-ink-faint">Último</dt>
                    <dd className="font-medium">{formatDate(r.lastTreatmentOn)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-faint">Dias</dt>
                    <dd className="tabular font-medium">{r.result.daysSince}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] text-ink-faint">Recomendada</dt>
                    <dd className="font-medium">{formatDate(r.result.dueOn)}</dd>
                    <dd className="text-xs text-ink-faint">{relativeDays(r.result.daysRemaining)}</dd>
                  </div>
                </dl>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="min-w-0 text-xs text-ink-faint">
                    {intervalSourceLabel(r.result.source)}: {r.result.intervalDays} dias{r.result.requiresEvaluation ? ' · indicativo, requer avaliação' : ''}
                  </p>
                  <Button size="sm" variant="ghost" icon={<Settings2 className="size-4" />} onClick={() => onAdjust(r)}>Ajustar</Button>
                </div>
              </li>
            ))}
          </ul>
          <Link to={`/clientes/${g.clientId}`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-rose-700">
            <UserRound className="size-4" /> Abrir ficha da cliente
          </Link>
        </div>
      )}
    </li>
  )
}
