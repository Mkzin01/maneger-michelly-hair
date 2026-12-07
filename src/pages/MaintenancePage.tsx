import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BellRing, CalendarCheck2, MessageCircle, Settings2 } from 'lucide-react'
import { usePhotos, useReminders, useServices, useSignedUrls } from '@/data/hooks'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { MAINTENANCE_STATUS, intervalSourceLabel, type MaintenanceRow, type MaintenanceStatus } from '@/domain/maintenance'
import { formatDate, formatDateTime, relativeDays } from '@/lib/dates'
import { formatPhone } from '@/lib/phone'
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

  const counts = useMemo(() => {
    const c = { contactar: 0, atrasada: 0, prevista: 0, aproximando: 0, em_dia: 0, todos: rows.length }
    for (const r of rows) {
      c[r.result.status]++
      if (r.needsContact) c.contactar++
    }
    return c
  }, [rows])

  const list = useMemo(
    () =>
      rows.filter((r) => {
        if (filter === 'contactar' && !r.needsContact) return false
        if (filter !== 'contactar' && filter !== 'todos' && r.result.status !== filter) return false
        if (serviceId && r.serviceId !== serviceId) return false
        if (hideContacted && r.contactedThisCycle) return false
        return true
      }),
    [rows, filter, serviceId, hideContacted],
  )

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
        subtitle="Calculado automaticamente todos os dias a partir do último atendimento concluído de cada serviço."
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
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <input type="checkbox" className="size-4 accent-rose-500" checked={hideContacted} onChange={(e) => setHideContacted(e.target.checked)} />
            Ocultar já contactadas neste ciclo
          </label>
        </div>
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BellRing className="size-6" />}
            title={rows.length === 0 ? 'Sem ciclos de manutenção' : 'Nenhuma cliente neste filtro'}
            description={rows.length === 0 ? 'Os ciclos são criados automaticamente ao registar atendimentos concluídos.' : 'Excelente — nada pendente aqui.'}
          />
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((r) => {
            const st = MAINTENANCE_STATUS[r.result.status]
            const path = photoByClient.get(r.clientId)
            return (
              <li key={r.reminderId}>
                <Card className={cn('p-4 sm:p-5', r.result.status === 'atrasada' && 'border-danger/20')}>
                  <div className="flex items-start gap-3.5">
                    <Link to={`/clientes/${r.clientId}`}><Avatar name={r.clientName} src={path ? urls[path] : null} size="lg" /></Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link to={`/clientes/${r.clientId}`} className="block truncate text-[16px] font-semibold hover:underline">{r.clientName}</Link>
                          <p className="text-[13px] text-ink-faint">{r.phone ? formatPhone(r.phone) : 'Sem telefone'}</p>
                        </div>
                        <Badge tone={st.tone} dot>{st.label}</Badge>
                      </div>
                    </div>
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-3 rounded-2xl bg-sand/60 p-3 text-sm">
                    <div className="min-w-0">
                      <dt className="text-[11px] text-ink-faint">Último serviço</dt>
                      <dd className="truncate font-medium">{r.serviceName}</dd>
                      <dd className="text-xs text-ink-faint">{formatDate(r.lastTreatmentOn)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-ink-faint">Dias decorridos</dt>
                      <dd className="tabular font-display text-2xl leading-tight font-semibold">{r.result.daysSince}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-ink-faint">Manutenção recomendada</dt>
                      <dd className="font-medium">{formatDate(r.result.dueOn)}</dd>
                      <dd className="text-xs text-ink-faint">{relativeDays(r.result.daysRemaining)}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-ink-faint">
                    {intervalSourceLabel(r.result.source)}: {r.result.intervalDays} dias{r.result.requiresEvaluation ? ' · indicativo, requer avaliação profissional' : ''}
                  </p>
                  {(r.nextAppointmentAt || r.lastContactAt || !r.marketingConsent) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {r.nextAppointmentAt && <Badge tone="success"><CalendarCheck2 className="size-3" /> Marcada {formatDateTime(r.nextAppointmentAt)}</Badge>}
                      {r.contactedThisCycle && r.lastContactAt && <Badge tone="info">Contactada {formatDate(r.lastContactAt.slice(0, 10))}</Badge>}
                      {!r.marketingConsent && <Badge tone="warning">Sem consentimento comercial</Badge>}
                    </div>
                  )}
                  <div className="mt-4 flex gap-2">
                    <Button
                      className="flex-1 bg-[#25D366] text-white hover:bg-[#1fb257]"
                      icon={<MessageCircle className="size-4" />}
                      onClick={() => qa.openMessage({ clientId: r.clientId, serviceId: r.serviceId })}
                    >
                      WhatsApp
                    </Button>
                    <IconButton label="Ajustar previsão" variant="secondary" onClick={() => setEditing(r)}><Settings2 className="size-4" /></IconButton>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      <ReminderFormModal open={!!editing} onClose={() => setEditing(null)} row={editing} reminder={reminders.find((x) => x.id === editing?.reminderId) ?? null} />
    </div>
  )
}
