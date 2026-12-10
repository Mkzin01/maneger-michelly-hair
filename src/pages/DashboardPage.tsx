import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, BellRing, CalendarClock, HeartHandshake, Package, Scissors, Users } from 'lucide-react'
import { useAppointments, useClients, useContacts, useExpenses, usePayments, useProducts, useProfile, useTreatments } from '@/data/hooks'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { buildSeries, summarize } from '@/domain/finance'
import { computeRecovery } from '@/domain/recovery'
import { MAINTENANCE_STATUS } from '@/domain/maintenance'
import { stockLevel, STOCK_LEVEL } from '@/domain/stock'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import { addDays, endOfMonth, formatDateLong, formatWeekdayShort, formatMonth, formatMonthShort, startOfMonth, toLisbonDate, toLisbonTime, todayISO } from '@/lib/dates'
import { formatEuro, formatNumber, formatPercent, UNIT_LABEL } from '@/lib/format'
import { Avatar, Badge, Card, CardHeader, EmptyState, PageLoader, Stat } from '@/components/ui/misc'
import { ButtonLink } from '@/components/ui/Button'
import { BarSeries, LineSeries } from '@/components/charts'
import { useQuickActions } from '@/components/quickActionsContext'

export default function DashboardPage() {
  const navigate = useNavigate()
  const qa = useQuickActions()
  const today = todayISO()
  const month = { from: startOfMonth(today), to: endOfMonth(today) }

  const { data: profile } = useProfile()
  const clients = useClients()
  const treatments = useTreatments()
  const payments = usePayments()
  const expenses = useExpenses()
  const appointments = useAppointments()
  const contacts = useContacts()
  const products = useProducts()
  const { rows } = useMaintenanceRows()

  const loading = clients.isLoading || treatments.isLoading || payments.isLoading || expenses.isLoading || appointments.isLoading

  const data = useMemo(() => {
    const cl = clients.data ?? []
    const tr = treatments.data ?? []
    const active = cl.filter((c) => !c.archived_at && !c.anonymized_at)
    const fin = summarize(month, payments.data ?? [], expenses.data ?? [], tr)
    const series = buildSeries('month', 6, today, payments.data ?? [], expenses.data ?? [], tr).map((p) => ({ ...p, label: formatMonthShort(p.key) }))
    const now = new Date().toISOString()
    const upcoming = (appointments.data ?? []).filter((a) => a.starts_at >= now && (a.status === 'scheduled' || a.status === 'confirmed')).slice(0, 6)
    const recovery = computeRecovery(contacts.data ?? [], tr)
    const lowStock = (products.data ?? []).filter((p) => p.active && stockLevel(p) !== 'ok')
    return {
      totalClients: active.length,
      newClients: cl.filter((c) => c.registered_on >= month.from && c.registered_on <= month.to).length,
      fin,
      series,
      upcoming,
      recovery,
      lowStock,
      approaching: rows.filter((r) => r.result.status === 'aproximando').length,
      due: rows.filter((r) => r.result.status === 'prevista').length,
      overdue: rows.filter((r) => r.result.status === 'atrasada').length,
      toContact: rows.filter((r) => r.needsContact && !r.contactedThisCycle),
    }
  }, [clients.data, treatments.data, payments.data, expenses.data, appointments.data, contacts.data, products.data, rows, today]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <PageLoader />

  const clientName = new Map((clients.data ?? []).map((c) => [c.id, c.full_name]))
  const hour = Number(toLisbonTime(new Date()).slice(0, 2))
  const greeting = hour < 12 ? 'Bom dia' : hour < 20 ? 'Boa tarde' : 'Boa noite'

  return (
    <div className="space-y-6">
      <header className="animate-fade-in">
        <p className="text-sm text-ink-faint first-letter:uppercase">{formatDateLong(today)}</p>
        <h1 className="mt-1 text-[2.3rem] leading-tight font-semibold sm:text-5xl">
          {greeting}, {profile?.display_name ?? 'Michelly'}
        </h1>
      </header>

      {/* Indicadores do mês */}
      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="accent" label={`Faturamento · ${formatMonth(today)}`} value={formatEuro(data.fin.revenue)} hint={`${data.fin.completedTreatments} atendimentos`} onClick={() => navigate('/financeiro')} />
        <Stat label="Margem estimada" value={formatEuro(data.fin.estimatedMargin)} hint={data.fin.marginRate !== null ? `${formatPercent(data.fin.marginRate)} do faturamento` : 'Sem faturamento'} onClick={() => navigate('/financeiro')} />
        <Stat label="Despesas registadas" value={formatEuro(data.fin.totalExpenses)} hint={`Custos diretos: ${formatEuro(data.fin.directCosts)}`} onClick={() => navigate('/financeiro')} />
        <Stat label="Atendimentos no mês" value={formatNumber(data.fin.completedTreatments)} icon={<Scissors className="size-4" />} hint={data.fin.averageTicket ? `Média ${formatEuro(data.fin.averageTicket)}` : undefined} onClick={() => navigate('/atendimentos')} />
        <Stat label="Clientes registadas" value={formatNumber(data.totalClients)} icon={<Users className="size-4" />} hint={`${data.newClients} novas este mês`} onClick={() => navigate('/clientes')} />
        <Stat label="Manutenção próxima" value={data.approaching + data.due} icon={<CalendarClock className="size-4" />} hint={`${data.approaching} a aproximar · ${data.due} previstas`} onClick={() => navigate('/manutencao')} />
        <Stat label="Manutenção atrasada" value={data.overdue} icon={<AlertTriangle className="size-4" />} hint="Ultrapassaram o período" onClick={() => navigate('/manutencao?estado=atrasada')} />
        <Stat
          label="Clientes recuperadas"
          value={data.recovery.recoveredClients}
          icon={<HeartHandshake className="size-4" />}
          hint={data.recovery.rate !== null ? `Taxa de recuperação ${formatPercent(data.recovery.rate)}` : 'Sem contactos registados'}
          onClick={() => navigate('/recuperacao')}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Clientes a contactar */}
        <Card className="lg:col-span-3">
          <CardHeader
            title={<span className="flex items-center gap-2"><BellRing className="size-4 shrink-0 text-rose-600" /> Clientes a contactar</span>}
            subtitle={`${data.toContact.length} sem marcação e ainda não contactadas neste ciclo`}
            action={<ButtonLink to="/manutencao" variant="ghost" size="sm">Ver todas <ArrowRight className="size-4" /></ButtonLink>}
          />
          {data.toContact.length === 0 ? (
            <EmptyState title="Tudo em dia" description="Nenhuma cliente precisa de contacto neste momento." className="py-8" />
          ) : (
            <ul className="divide-y divide-line/60 px-2 pb-2">
              {data.toContact.slice(0, 6).map((r) => (
                <li key={r.reminderId} className="flex items-center gap-3 rounded-2xl px-3 py-2.5">
                  <Link to={`/clientes/${r.clientId}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={r.clientName} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium">{r.clientName}</span>
                      <span className="block truncate text-xs text-ink-faint">{r.serviceName} · há {r.result.daysSince} dias</span>
                    </span>
                  </Link>
                  <Badge tone={MAINTENANCE_STATUS[r.result.status].tone}>{MAINTENANCE_STATUS[r.result.status].label}</Badge>
                  <button onClick={() => qa.openMessage({ clientId: r.clientId, serviceId: r.serviceId })} className="hidden rounded-full bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 sm:block">
                    Mensagem
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Próximas marcações */}
        <Card className="lg:col-span-2">
          <CardHeader title="Próximas marcações" action={<ButtonLink to="/agenda" variant="ghost" size="sm">Agenda <ArrowRight className="size-4" /></ButtonLink>} />
          {data.upcoming.length === 0 ? (
            <EmptyState title="Agenda livre" description="Não há marcações futuras." className="py-8" action={<button className="text-sm font-medium text-rose-700" onClick={() => qa.openAppointment()}>Nova marcação</button>} />
          ) : (
            <ul className="space-y-1 px-2 pb-3">
              {data.upcoming.map((a) => {
                const d = new Date(a.starts_at)
                const day = toLisbonDate(d)
                return (
                  <li key={a.id}>
                    <button onClick={() => navigate(`/agenda?dia=${day}`)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-sand/60">
                      <span className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-sand py-1.5">
                        <span className="tabular text-[15px] font-semibold">{toLisbonTime(d)}</span>
                        <span className="text-[10px] text-ink-faint uppercase">{day === today ? 'hoje' : day === addDays(today, 1) ? 'amanhã' : day <= addDays(today, 6) ? formatWeekdayShort(day) : day.slice(8, 10) + '/' + day.slice(5, 7)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{clientName.get(a.client_id) ?? 'Cliente'}</span>
                        <span className="block truncate text-xs text-ink-faint">{a.service_name} · {a.duration_minutes} min</span>
                      </span>
                      <Badge tone={APPOINTMENT_STATUS[a.status as AppointmentStatus].tone}>{APPOINTMENT_STATUS[a.status as AppointmentStatus].label}</Badge>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Gráficos */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Faturamento" subtitle="Últimos 6 meses (pagamentos recebidos)" />
          <div className="px-3 pb-4"><BarSeries data={data.series} dataKey="revenue" title="Faturamento" /></div>
        </Card>
        <Card>
          <CardHeader title="Evolução dos atendimentos" subtitle="Atendimentos concluídos por mês" />
          <div className="px-3 pb-4"><LineSeries data={data.series} dataKey="treatments" title="Atendimentos" /></div>
        </Card>
      </div>

      {data.lowStock.length > 0 && (
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><Package className="size-4 text-warning" /> Alertas de stock</span>} action={<ButtonLink to="/produtos" variant="ghost" size="sm">Produtos <ArrowRight className="size-4" /></ButtonLink>} />
          <ul className="grid gap-2 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.lowStock.slice(0, 6).map((p) => {
              const lvl = stockLevel(p)
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 rounded-2xl bg-sand/60 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="tabular text-xs text-ink-faint">{formatNumber(p.quantity_available)} {UNIT_LABEL[p.unit]} · mín. {formatNumber(p.min_stock)}</span>
                  </span>
                  <Badge tone={STOCK_LEVEL[lvl].tone}>{STOCK_LEVEL[lvl].label}</Badge>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
