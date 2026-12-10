import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BellRing, CalendarPlus, CheckCheck, ChevronLeft, ChevronRight, MonitorSmartphone } from 'lucide-react'
import { useAppointments, useClients } from '@/data/hooks'
import { confirmationState, lisbonMinutes, monthGrid, reminderState, weekDays } from '@/domain/agenda'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import { addDays, addMonths, formatDateLong, formatDateMedium, formatMonth, formatWeekdayShort, startOfMonth, toLisbonDate, toLisbonTime, todayISO } from '@/lib/dates'
import { formatEuro } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { Badge, Card, EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui/misc'
import { Button, IconButton } from '@/components/ui/Button'
import { useQuickActions } from '@/components/quickActionsContext'
import { DayTimeline } from '@/components/agenda/DayTimeline'
import { AppointmentSheet } from '@/components/agenda/AppointmentSheet'
import { useNow } from '@/hooks/useNow'
import { useMediaQuery } from '@/hooks/useMediaQuery'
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

  const { data: appointments = [], isLoading } = useAppointments({ refetchInterval: 60_000 })
  const { data: clients = [] } = useClients()
  const qa = useQuickActions()
  const navigate = useNavigate()
  const now = useNow(30_000)
  const wide = useMediaQuery('(min-width: 768px)')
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
        actions={
          <>
            <Button variant="secondary" className="max-md:hidden" icon={<MonitorSmartphone className="size-4" />} onClick={() => navigate('/salao')}>Modo salão</Button>
            <Button icon={<CalendarPlus className="size-4" />} onClick={() => qa.openAppointment({ defaults: { date: day >= today ? day : today } })}>Nova marcação</Button>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconButton label="Anterior" variant="secondary" onClick={() => step(-1)}><ChevronLeft className="size-4" /></IconButton>
          <IconButton label="Seguinte" variant="secondary" onClick={() => step(1)}><ChevronRight className="size-4" /></IconButton>
          <button onClick={() => setDay(today)} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-sand">Hoje</button>
          <h2 className="ml-1 font-sans text-[15px] font-semibold tracking-normal first-letter:uppercase">{title}</h2>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex min-h-11 items-center gap-2 text-[14px] text-ink-soft">
            <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} /> Canceladas
          </label>
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'dia', label: 'Dia' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]} />
        </div>
      </div>

      {view === 'dia' && (
        <>
          {/* Telemóvel: lista */}
          {!wide && (
            <DayList items={byDay.get(day) ?? []} clientById={clientById} now={now} onSelect={setSelected} onNew={() => qa.openAppointment({ defaults: { date: day } })} />
          )}
          {/* iPad e computador: grelha de horas */}
          {wide && (
          <Card className="px-3 pt-4 pb-2">
            <DayTimeline
              day={day}
              items={byDay.get(day) ?? []}
              now={now}
              clientName={(id) => clientById.get(id)?.full_name ?? 'Cliente'}
              onSelect={setSelected}
              onEmptySlot={(time) => qa.openAppointment({ defaults: { date: day, time } })}
            />
            <p className="px-2 pt-2 text-right text-[12px] text-ink-faint">Toque num horário livre para criar uma marcação.</p>
          </Card>
          )}
        </>
      )}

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

      <AppointmentSheet appointment={selected ? appointments.find((a) => a.id === selected.id) ?? selected : null} onClose={() => setSelected(null)} clientById={clientById} now={now} />
    </div>
  )
}

function DayList({ items, clientById, now, onSelect, onNew }: { items: Appointment[]; clientById: Map<string, { full_name: string; phone: string | null }>; now: Date; onSelect: (a: Appointment) => void; onNew: () => void }) {
  if (items.length === 0)
    return <Card><EmptyState icon={<CalendarPlus className="size-6" />} title="Sem marcações" description="Dia livre na agenda." action={<Button onClick={onNew}>Nova marcação</Button>} /></Card>
  return (
    <ul className="space-y-3">
      {items.map((a) => {
        const st = APPOINTMENT_STATUS[a.status as AppointmentStatus]
        const c = clientById.get(a.client_id)
        const startMin = lisbonMinutes(new Date(a.starts_at))
        const running = toLisbonDate(new Date(a.starts_at)) === todayISO(now) && a.status !== 'cancelled' && a.status !== 'no_show' && startMin <= lisbonMinutes(now) && lisbonMinutes(now) < startMin + a.duration_minutes
        const reminder = reminderState(a, now)
        const confirmation = confirmationState(a, now)
        return (
          <li key={a.id}>
            <button onClick={() => onSelect(a)} className={cn('flex w-full items-stretch gap-4 rounded-3xl border border-line/70 bg-white p-4 text-left shadow-soft transition-all hover:-translate-y-0.5 active:scale-[0.99]', a.status === 'cancelled' && 'opacity-60', running && 'ring-2 ring-rose-300')}>
              <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-sand">
                <span className="tabular text-lg font-semibold">{toLisbonTime(new Date(a.starts_at))}</span>
                <span className="tabular text-[11px] text-ink-faint">{toLisbonTime(new Date(a.ends_at))}</span>
              </div>
              <div className="min-w-0 flex-1 py-0.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-[16px] font-semibold">{c?.full_name ?? 'Cliente'}</p>
                  <Badge tone={running ? 'accent' : st.tone} className="shrink-0">{running ? 'A decorrer' : st.label}</Badge>
                </div>
                <p className="truncate text-sm text-ink-soft">{a.service_name}{a.expected_price != null ? ` · ${formatEuro(a.expected_price)}` : ''}</p>
                {a.notes && <p className="mt-1 truncate text-xs text-ink-faint">{a.notes}</p>}
                {(reminder === 'due' || reminder === 'sent' || confirmation === 'sent') && (
                  <p className="mt-1.5 flex flex-wrap gap-1.5">
                    {reminder === 'due' && <span className="inline-flex items-center gap-1 rounded-full bg-warning px-2 py-0.5 text-[11px] font-semibold text-white"><BellRing className="size-3" /> Enviar lembrete</span>}
                    {reminder === 'sent' ? <span className="inline-flex items-center gap-1 text-[12px] text-success"><CheckCheck className="size-3.5" /> Lembrete enviado</span>
                      : confirmation === 'sent' ? <span className="inline-flex items-center gap-1 text-[12px] text-success"><CheckCheck className="size-3.5" /> Confirmação enviada</span> : null}
                  </p>
                )}
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
