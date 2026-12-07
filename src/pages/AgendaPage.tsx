import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Pencil, Scissors, UserX, X } from 'lucide-react'
import { useAppointments, useClients, useSetAppointmentStatus, useTreatments } from '@/data/hooks'
import { monthGrid, weekDays } from '@/domain/agenda'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import { addDays, addMonths, formatDateLong, formatDateMedium, formatMonth, formatWeekdayShort, startOfMonth, toLisbonDate, toLisbonTime, todayISO } from '@/lib/dates'
import { formatEuro } from '@/lib/format'
import { formatPhone } from '@/lib/phone'
import type { Appointment } from '@/lib/types'
import { Badge, Card, EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui/misc'
import { Button, IconButton } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useQuickActions } from '@/components/quickActionsContext'
import { cn } from '@/lib/cn'

type View = 'dia' | 'semana' | 'mes'

const statusBar: Record<string, string> = {
  scheduled: 'bg-gold',
  confirmed: 'bg-info',
  completed: 'bg-success',
  cancelled: 'bg-line',
  no_show: 'bg-danger',
}

export default function AgendaPage() {
  const [params, setParams] = useSearchParams()
  const today = todayISO()
  const day = params.get('dia') ?? today
  const view = (params.get('vista') as View) ?? 'dia'
  const setDay = (d: string) => setParams((p) => { p.set('dia', d); return p }, { replace: true })
  const setView = (v: View) => setParams((p) => { p.set('vista', v); return p }, { replace: true })

  const { data: appointments = [], isLoading } = useAppointments()
  const { data: clients = [] } = useClients()
  const qa = useQuickActions()
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const byDay = useMemo(() => {
    const m = new Map<string, Appointment[]>()
    for (const a of appointments) {
      if (!showCancelled && a.status === 'cancelled') continue
      const d = toLisbonDate(new Date(a.starts_at))
      m.set(d, [...(m.get(d) ?? []), a])
    }
    return m
  }, [appointments, showCancelled])

  const step = (dir: 1 | -1) => {
    if (view === 'dia') setDay(addDays(day, dir))
    else if (view === 'semana') setDay(addDays(day, 7 * dir))
    else setDay(addMonths(startOfMonth(day), dir))
  }

  const title = view === 'mes' ? formatMonth(day) : view === 'semana' ? `Semana de ${formatDateMedium(weekDays(day)[0])}` : formatDateLong(day)

  if (isLoading) return <PageLoader />

  return (
    <div>
      <PageHeader
        title="Agenda"
        actions={<Button icon={<CalendarPlus className="size-4" />} onClick={() => qa.openAppointment({ defaults: { date: day >= today ? day : today } })}>Nova marcação</Button>}
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconButton label="Anterior" variant="secondary" onClick={() => step(-1)}><ChevronLeft className="size-4" /></IconButton>
          <IconButton label="Seguinte" variant="secondary" onClick={() => step(1)}><ChevronRight className="size-4" /></IconButton>
          <button onClick={() => setDay(today)} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-sand">Hoje</button>
          <h2 className="ml-1 font-sans text-[15px] font-semibold tracking-normal first-letter:uppercase">{title}</h2>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-[13px] text-ink-soft">
            <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} className="accent-rose-500" /> Canceladas
          </label>
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'dia', label: 'Dia' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]} />
        </div>
      </div>

      {view === 'dia' && <DayList items={byDay.get(day) ?? []} clientById={clientById} onSelect={setSelected} onNew={() => qa.openAppointment({ defaults: { date: day } })} />}

      {view === 'semana' && (
        <div className="grid gap-3 lg:grid-cols-7">
          {weekDays(day).map((d) => {
            const items = byDay.get(d) ?? []
            return (
              <Card key={d} className={cn('p-3 lg:min-h-64', d === today && 'ring-2 ring-rose-200')}>
                <button onClick={() => { setDay(d); setView('dia') }} className="mb-2 flex w-full items-baseline justify-between px-1">
                  <span className="inline-block text-xs font-medium text-ink-faint first-letter:uppercase">{formatWeekdayShort(d)}</span>
                  <span className={cn('font-display text-xl font-semibold', d === today && 'text-rose-600')}>{d.slice(8)}</span>
                </button>
                {items.length === 0 ? <p className="px-1 text-xs text-ink-faint">—</p> : (
                  <ul className="space-y-1.5">
                    {items.map((a) => (
                      <li key={a.id}>
                        <button onClick={() => setSelected(a)} className={cn('flex w-full gap-2 rounded-xl bg-sand/70 p-2 text-left text-xs hover:bg-sand', a.status === 'cancelled' && 'opacity-50 line-through')}>
                          <span className={cn('w-1 shrink-0 rounded-full', statusBar[a.status])} />
                          <span className="min-w-0">
                            <span className="tabular block font-semibold">{toLisbonTime(new Date(a.starts_at))}</span>
                            <span className="block truncate">{clientById.get(a.client_id)?.full_name ?? 'Cliente'}</span>
                            <span className="block truncate text-ink-faint">{a.service_name}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {view === 'mes' && (
        <Card className="p-3 sm:p-4">
          <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-medium tracking-wide text-ink-faint uppercase">
            {['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthGrid(day).flat().map((d) => {
              const items = (byDay.get(d) ?? []).filter((a) => a.status !== 'cancelled')
              const inMonth = d.slice(0, 7) === day.slice(0, 7)
              return (
                <button
                  key={d}
                  onClick={() => { setDay(d); setView('dia') }}
                  className={cn('flex aspect-square flex-col items-center justify-start rounded-2xl p-1 pt-2 text-sm transition-colors hover:bg-sand sm:aspect-auto sm:min-h-24 sm:items-start sm:p-2', !inMonth && 'opacity-35', d === today && 'bg-rose-50')}
                >
                  <span className={cn('tabular font-medium', d === today && 'text-rose-700')}>{Number(d.slice(8))}</span>
                  {items.length > 0 && (
                    <>
                      <span className="mt-1 flex gap-0.5 sm:hidden">{items.slice(0, 3).map((a) => <span key={a.id} className={cn('size-1.5 rounded-full', statusBar[a.status])} />)}</span>
                      <span className="mt-1 hidden w-full space-y-0.5 sm:block">
                        {items.slice(0, 3).map((a) => (
                          <span key={a.id} className="block truncate rounded-md bg-sand px-1.5 py-0.5 text-left text-[11px]">{toLisbonTime(new Date(a.starts_at))} {clientById.get(a.client_id)?.full_name.split(' ')[0]}</span>
                        ))}
                        {items.length > 3 && <span className="block text-[11px] text-ink-faint">+{items.length - 3}</span>}
                      </span>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        </Card>
      )}

      <AppointmentSheet appointment={selected} onClose={() => setSelected(null)} clientById={clientById} />
    </div>
  )
}

function DayList({ items, clientById, onSelect, onNew }: { items: Appointment[]; clientById: Map<string, { full_name: string; phone: string | null }>; onSelect: (a: Appointment) => void; onNew: () => void }) {
  if (items.length === 0)
    return <Card><EmptyState icon={<CalendarPlus className="size-6" />} title="Sem marcações" description="Dia livre na agenda." action={<Button onClick={onNew}>Nova marcação</Button>} /></Card>
  return (
    <ul className="space-y-3">
      {items.map((a) => {
        const st = APPOINTMENT_STATUS[a.status as AppointmentStatus]
        const c = clientById.get(a.client_id)
        return (
          <li key={a.id}>
            <button onClick={() => onSelect(a)} className={cn('flex w-full items-stretch gap-4 rounded-3xl border border-line/70 bg-white p-4 text-left shadow-soft transition-all hover:-translate-y-0.5', a.status === 'cancelled' && 'opacity-60')}>
              <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-sand">
                <span className="tabular text-lg font-semibold">{toLisbonTime(new Date(a.starts_at))}</span>
                <span className="tabular text-[11px] text-ink-faint">{toLisbonTime(new Date(a.ends_at))}</span>
              </div>
              <div className="min-w-0 flex-1 py-0.5">
                <p className="truncate text-[16px] font-semibold">{c?.full_name ?? 'Cliente'}</p>
                <p className="truncate text-sm text-ink-soft">{a.service_name} · {a.duration_minutes} min{a.expected_price != null ? ` · ${formatEuro(a.expected_price)}` : ''}</p>
                {a.notes && <p className="mt-1 truncate text-xs text-ink-faint">{a.notes}</p>}
              </div>
              <Badge tone={st.tone} className="self-start">{st.label}</Badge>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function AppointmentSheet({ appointment, onClose, clientById }: { appointment: Appointment | null; onClose: () => void; clientById: Map<string, { full_name: string; phone: string | null }> }) {
  const setStatus = useSetAppointmentStatus()
  const { data: treatments = [] } = useTreatments()
  const navigate = useNavigate()
  const qa = useQuickActions()
  const [confirm, setConfirm] = useState<'cancelled' | 'no_show' | null>(null)
  if (!appointment) return null
  const a = appointment
  const c = clientById.get(a.client_id)
  const st = APPOINTMENT_STATUS[a.status as AppointmentStatus]
  const active = a.status === 'scheduled' || a.status === 'confirmed'
  const treatment = treatments.find((t) => t.appointment_id === a.id)

  const change = async (status: AppointmentStatus) => {
    await setStatus.mutateAsync({ id: a.id, status }).catch(() => null)
    setConfirm(null)
    onClose()
  }

  return (
    <>
      <Modal
        open={!!appointment && !confirm}
        onClose={onClose}
        title={c?.full_name ?? 'Marcação'}
        description={`${formatDateLong(toLisbonDate(new Date(a.starts_at)))} · ${toLisbonTime(new Date(a.starts_at))}–${toLisbonTime(new Date(a.ends_at))}`}
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            <span className="text-sm text-ink-soft">{a.service_name}{a.expected_price != null ? ` · ${formatEuro(a.expected_price)} previsto` : ''}</span>
          </div>
          {c?.phone && <p className="text-sm text-ink-soft">Telefone: {formatPhone(c.phone)}</p>}
          {a.notes && <p className="rounded-2xl bg-sand px-4 py-3 text-sm">{a.notes}</p>}
          <div className="grid grid-cols-2 gap-2">
            {active && (
              <Button className="col-span-2" icon={<Scissors className="size-4" />} onClick={() => { onClose(); navigate(`/atendimentos/novo?marcacao=${a.id}`) }}>
                Concluir e registar atendimento
              </Button>
            )}
            {treatment && <Button className="col-span-2" variant="secondary" onClick={() => { onClose(); navigate(`/atendimentos/${treatment.id}/editar`) }}>Ver atendimento</Button>}
            {a.status === 'scheduled' && <Button variant="soft" icon={<Check className="size-4" />} loading={setStatus.isPending} onClick={() => change('confirmed')}>Confirmar presença</Button>}
            {active && <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => { onClose(); qa.openAppointment({ appointment: a }) }}>Editar / reagendar</Button>}
            {active && <Button variant="secondary" icon={<UserX className="size-4" />} onClick={() => setConfirm('no_show')}>Falta</Button>}
            {active && <Button variant="secondary" className="text-danger" icon={<X className="size-4" />} onClick={() => setConfirm('cancelled')}>Cancelar</Button>}
            {(a.status === 'cancelled' || a.status === 'no_show') && <Button variant="secondary" onClick={() => change('scheduled')}>Reabrir marcação</Button>}
            <Button variant="ghost" className="col-span-2" onClick={() => { onClose(); navigate(`/clientes/${a.client_id}`) }}>Abrir ficha da cliente</Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm === 'cancelled' ? 'Cancelar marcação?' : 'Registar falta?'}
        description={confirm === 'cancelled' ? 'O horário fica livre na agenda.' : 'A falta fica registada no histórico da cliente. Não altera os ciclos de manutenção.'}
        danger={confirm === 'cancelled'}
        confirmLabel={confirm === 'cancelled' ? 'Cancelar marcação' : 'Registar falta'}
        loading={setStatus.isPending}
        onConfirm={() => change(confirm!)}
      />
    </>
  )
}
