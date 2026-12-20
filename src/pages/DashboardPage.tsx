import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, BellRing, CalendarClock, CalendarPlus, CheckCheck, HeartHandshake, MessageCircle, Package, Scissors, Users } from 'lucide-react'
import { useAppointments, useClients, useContacts, useExpenses, usePayments, useProducts, useProfile, useTreatments } from '@/data/hooks'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { buildSeries, summarize } from '@/domain/finance'
import { computeRecovery } from '@/domain/recovery'
import { MAINTENANCE_STATUS, groupByClient } from '@/domain/maintenance'
import { ALL_SERVICES } from '@/domain/messages'
import { lisbonMinutes, reminderState } from '@/domain/agenda'
import type { Appointment } from '@/lib/types'
import { stockLevel, STOCK_LEVEL } from '@/domain/stock'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import { addDays, addMonths, endOfMonth, sameDayPreviousMonth, formatDateLong, formatWeekdayShort, formatMonth, formatMonthShort, startOfMonth, toLisbonDate, toLisbonTime, todayISO } from '@/lib/dates'
import { formatEuro, formatNumber, formatPercent, UNIT_LABEL } from '@/lib/format'
import { Avatar, Badge, Card, CardHeader, EmptyState, PageLoader, Stat } from '@/components/ui/misc'
import { Button, ButtonLink, IconButton } from '@/components/ui/Button'
import { AppointmentSheet } from '@/components/agenda/AppointmentSheet'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/cn'
import { BarSeries, LineSeries } from '@/components/charts'
import { useQuickActions } from '@/components/quickActionsContext'
import { useAppointmentColor } from '@/components/agenda/serviceColors'

export default function DashboardPage() {
  const colorOf = useAppointmentColor()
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
  const now = useNow(60_000)
  const [selected, setSelected] = useState<Appointment | null>(null)

  const loading = clients.isLoading || treatments.isLoading || payments.isLoading || expenses.isLoading || appointments.isLoading

  const data = useMemo(() => {
    const cl = clients.data ?? []
    const tr = treatments.data ?? []
    const active = cl.filter((c) => !c.archived_at && !c.anonymized_at)
    const fin = summarize(month, payments.data ?? [], expenses.data ?? [], tr)
    // Mesmo período do mês anterior (do dia 1 até ao mesmo dia), para comparar a margem.
    const prevFrom = addMonths(month.from, -1)
    const prevTo = sameDayPreviousMonth(today)
    const prevFin = summarize({ from: prevFrom, to: prevTo }, payments.data ?? [], expenses.data ?? [], tr)
    const series = buildSeries('month', 6, today, payments.data ?? [], expenses.data ?? [], tr).map((p) => ({ ...p, label: formatMonthShort(p.key) }))
    const now = new Date().toISOString()
    const todayList = (appointments.data ?? [])
      .filter((a) => toLisbonDate(new Date(a.starts_at)) === today && a.status !== 'cancelled')
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    const upcoming = (appointments.data ?? [])
      .filter((a) => a.starts_at >= now && (a.status === 'scheduled' || a.status === 'confirmed') && toLisbonDate(new Date(a.starts_at)) !== today)
      .slice(0, 5)
    const recovery = computeRecovery(contacts.data ?? [], tr)
    const lowStock = (products.data ?? []).filter((p) => p.active && stockLevel(p) !== 'ok')
    return {
      totalClients: active.length,
      newClients: cl.filter((c) => c.registered_on >= month.from && c.registered_on <= month.to).length,
      fin,
      prevFin,
      prevTo,
      todayList,
      series,
      upcoming,
      recovery,
      lowStock,
      // Contagens por cliente (como na página Contactar), não por serviço.
      approaching: new Set(rows.filter((r) => r.result.status === 'aproximando').map((r) => r.clientId)).size,
      due: new Set(rows.filter((r) => r.result.status === 'prevista').map((r) => r.clientId)).size,
      overdue: new Set(rows.filter((r) => r.result.status === 'atrasada').map((r) => r.clientId)).size,
      toContact: groupByClient(rows.filter((r) => r.needsContact && !r.contactedThisCycle)),
    }
  }, [clients.data, treatments.data, payments.data, expenses.data, appointments.data, contacts.data, products.data, rows, today]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <PageLoader />

  const clientById = new Map((clients.data ?? []).map((c) => [c.id, c]))
  const clientName = new Map((clients.data ?? []).map((c) => [c.id, c.full_name]))
  const nowMin = lisbonMinutes(now)
  const remindersDue = data.todayList.filter((a) => reminderState(a, now) === 'due').length
  const negativeMargin = data.fin.estimatedMargin < 0
  const marginHint = (
    <>
      {negativeMargin && <span className="block">Despesas do mês já lançadas; receitas ainda a chegar.</span>}
      <span className="block">
        Mês passado até dia {Number(data.prevTo.slice(8, 10))}: {formatEuro(data.prevFin.estimatedMargin)}
      </span>
    </>
  )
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

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Hoje */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Hoje"
            subtitle={data.todayList.length ? `${data.todayList.length} marcaç${data.todayList.length === 1 ? 'ão' : 'ões'}${remindersDue ? ` · ${remindersDue} lembrete${remindersDue === 1 ? '' : 's'} por enviar` : ''}` : undefined}
            action={<ButtonLink to="/agenda" variant="ghost" size="sm">Agenda <ArrowRight className="size-4" /></ButtonLink>}
          />
          {data.todayList.length === 0 ? (
            <EmptyState title="Sem marcações hoje" className="py-6" action={<Button variant="secondary" size="sm" icon={<CalendarPlus className="size-4" />} onClick={() => qa.openAppointment({ defaults: { date: today } })}>Nova marcação</Button>} />
          ) : (
            <ul className="space-y-1 px-2 pb-3">
              {data.todayList.map((a) => {
                const start = lisbonMinutes(new Date(a.starts_at))
                const running = (a.status === 'scheduled' || a.status === 'confirmed') && start <= nowMin && nowMin < start + a.duration_minutes
                const done = a.status === 'completed' || a.status === 'no_show'
                const st = APPOINTMENT_STATUS[a.status as AppointmentStatus]
                const rem = reminderState(a, now)
                return (
                  <li key={a.id}>
                    <button onClick={() => setSelected(a)} className={cn('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-sand/60 active:bg-sand', running && 'bg-rose-50 ring-1 ring-rose-200', done && 'opacity-60')}>
                      <span className="tabular w-12 shrink-0 text-[15px] font-semibold">{toLisbonTime(new Date(a.starts_at))}</span>
                      <span className="w-1.5 shrink-0 self-stretch rounded-full" style={{ backgroundColor: colorOf(a).strong }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{clientName.get(a.client_id) ?? 'Cliente'}</span>
                        <span className="block truncate text-xs text-ink-faint">{a.service_name}</span>
                      </span>
                      {rem === 'due' ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning px-2 py-0.5 text-[11px] font-semibold text-white"><BellRing className="size-3" /> Lembrete</span>
                      ) : rem === 'sent' ? (
                        <CheckCheck className="size-4 shrink-0 text-success" aria-label="Lembrete enviado" />
                      ) : null}
                      <Badge tone={running ? 'accent' : st.tone} className="shrink-0">{running ? 'A decorrer' : st.label}</Badge>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        {/* Clientes a contactar */}
        <Card className="lg:col-span-3">
          <CardHeader
            title={<span className="flex items-center gap-2"><BellRing className="size-4 shrink-0 text-rose-600" /> Clientes a contactar</span>}
            subtitle={data.toContact.length ? `${data.toContact.length} sem marcação e ainda não contactadas` : undefined}
            action={<ButtonLink to="/manutencao" variant="ghost" size="sm">Todas <ArrowRight className="size-4" /></ButtonLink>}
          />
          {data.toContact.length === 0 ? (
            <EmptyState title="Tudo em dia" description="Nenhuma cliente precisa de contacto neste momento." className="py-8" />
          ) : (
            <ul className="divide-y divide-line/60 px-2 pb-2">
              {data.toContact.slice(0, 5).map((g) => {
                const st = MAINTENANCE_STATUS[g.worst.result.status]
                return (
                  <li key={g.clientId} className="flex items-center gap-3 px-3 py-2">
                    <Link to={`/clientes/${g.clientId}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={g.clientName} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{g.clientName}</span>
                        <span className="block truncate text-xs text-ink-faint">
                          {g.rows.length === 1 ? `${g.worst.serviceName} · há ${g.worst.result.daysSince} dias` : g.rows.map((r) => r.serviceName).join(' · ')}
                        </span>
                      </span>
                      <Badge tone={st.tone} className="shrink-0">{st.label}</Badge>
                    </Link>
                    <IconButton
                      label={`Mensagem a ${g.clientName}`}
                      className="size-10 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      onClick={() => qa.openMessage({ clientId: g.clientId, serviceId: g.rows.length > 1 ? ALL_SERVICES : g.worst.serviceId })}
                    >
                      <MessageCircle className="size-4" />
                    </IconButton>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Indicadores do mês */}
      <div>
      <h2 className="mb-3 text-[13px] font-semibold tracking-wide text-ink-faint uppercase">Este mês</h2>
      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="accent" label={`Faturamento · ${formatMonth(today)}`} value={formatEuro(data.fin.revenue)} hint={`${data.fin.completedTreatments} atendimentos`} onClick={() => navigate('/financeiro')} />
        <Stat label="Margem estimada" value={formatEuro(data.fin.estimatedMargin)} hint={marginHint} onClick={() => navigate('/financeiro')} />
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
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Próximas marcações */}
        <Card className="lg:col-span-2">
          <CardHeader title="Próximos dias" action={<ButtonLink to="/agenda" variant="ghost" size="sm">Agenda <ArrowRight className="size-4" /></ButtonLink>} />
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
        <Card className="lg:col-span-3">
          <CardHeader title="Faturamento" subtitle="Últimos 6 meses (pagamentos recebidos)" />
          <div className="px-3 pb-4"><BarSeries data={data.series} dataKey="revenue" title="Faturamento" /></div>
        </Card>
      </div>

      {/* Gráficos */}
      <div className="grid gap-6">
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

      <AppointmentSheet appointment={selected ? (appointments.data ?? []).find((a) => a.id === selected.id) ?? selected : null} onClose={() => setSelected(null)} clientById={clientById} now={now} />
    </div>
  )
}
