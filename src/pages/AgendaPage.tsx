import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarPlus, ChevronLeft, ChevronRight, MonitorSmartphone } from 'lucide-react'
import { useAppointments, useClients } from '@/data/hooks'
import { monthGrid, weekDays } from '@/domain/agenda'
import { addDays, addMonths, formatDateLong, formatDateMedium, formatMonth, formatWeekdayShort, startOfMonth, toLisbonDate, toLisbonTime, todayISO } from '@/lib/dates'
import type { Appointment } from '@/lib/types'
import { Card, PageHeader, PageLoader, Segmented } from '@/components/ui/misc'
import { Button, IconButton } from '@/components/ui/Button'
import { useQuickActions } from '@/components/quickActionsContext'
import { DayTimeline } from '@/components/agenda/DayTimeline'
import { AppointmentSheet } from '@/components/agenda/AppointmentSheet'
import { DayAgenda } from '@/components/agenda/DayAgenda'
import { ServiceLegend } from '@/components/agenda/ServiceLegend'
import { isFaded, useAppointmentColor } from '@/components/agenda/serviceColors'
import { useNow } from '@/hooks/useNow'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/cn'

type View = 'dia' | 'semana' | 'mes'


export default function AgendaPage() {
  const [params, setParams] = useSearchParams()
  const today = todayISO()
  const day = params.get('dia') ?? today
  const view = (params.get('vista') as View) ?? 'dia'
  const setDay = (d: string) => setParams((p) => { p.set('dia', d); return p }, { replace: true })
  const setView = (v: View) => setParams((p) => { p.set('vista', v); return p }, { replace: true })

  const { data: appointments = [], isLoading } = useAppointments({ refetchInterval: 60_000 })
  const { data: clients = [] } = useClients()
  const colorOf = useAppointmentColor()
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

  // Marcações do período visível (para a legenda de cores).
  const visible = useMemo(() => {
    const days = view === 'dia' ? [day] : view === 'semana' ? weekDays(day) : monthGrid(day).flat().filter((d) => d.slice(0, 7) === day.slice(0, 7))
    return days.flatMap((d) => byDay.get(d) ?? [])
  }, [view, day, byDay])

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
        <Card className="px-2 pt-4 pb-2 sm:px-3">
          <DayTimeline
            day={day}
            items={byDay.get(day) ?? []}
            now={now}
            hourHeight={wide ? 72 : 64}
            clientName={(id) => clientById.get(id)?.full_name ?? 'Cliente'}
            onSelect={setSelected}
            onEmptySlot={(time) => qa.openAppointment({ defaults: { date: day, time } })}
          />
          <p className="px-2 pt-2 text-right text-[12px] text-ink-faint">Toque num horário livre para criar uma marcação.</p>
        </Card>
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
                        <button
                          onClick={() => setSelected(a)}
                          className={cn('flex w-full gap-2 rounded-xl border-l-4 p-2 text-left text-xs transition-opacity hover:opacity-90', isFaded(a.status) ? 'text-ink' : 'text-white', (a.status === 'cancelled' || a.status === 'no_show') && 'opacity-55 line-through')}
                          style={{ backgroundColor: isFaded(a.status) ? colorOf(a).soft : colorOf(a).strong, borderLeftColor: isFaded(a.status) ? colorOf(a).strong : 'rgba(0,0,0,0.18)' }}
                        >
                          <span className="min-w-0">
                            <span className="tabular block font-semibold">{toLisbonTime(new Date(a.starts_at))}</span>
                            <span className="block truncate font-medium">{clientById.get(a.client_id)?.full_name ?? 'Cliente'}</span>
                            <span className={cn('block truncate', isFaded(a.status) ? 'text-ink-soft' : 'text-white/85')}>{a.service_name}</span>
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
                  onClick={() => {
                    setDay(d)
                    // No telemóvel o resumo do dia fica abaixo do calendário: trazê-lo à vista.
                    if (!window.matchMedia('(min-width: 1024px)').matches) {
                      requestAnimationFrame(() => document.getElementById('agenda-do-dia')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
                    }
                  }}
                  aria-pressed={d === day}
                  aria-label={`${formatDateLong(d)}${items.length ? `, ${items.length} marcaç${items.length === 1 ? 'ão' : 'ões'}` : ''}`}
                  className={cn(
                    'flex aspect-square flex-col items-center justify-start rounded-2xl p-1 pt-2 text-sm transition-colors hover:bg-sand sm:aspect-auto sm:min-h-24 sm:items-start sm:p-2',
                    !inMonth && 'opacity-35',
                    d === today && 'bg-rose-50',
                    d === day && 'bg-ink text-ivory hover:bg-ink/90',
                  )}
                >
                  <span className={cn('tabular font-medium', d === today && d !== day && 'text-rose-700')}>{Number(d.slice(8))}</span>
                  {items.length > 0 && (
                    <>
                      <span className="mt-1 flex gap-0.5 sm:hidden">{items.slice(0, 3).map((a) => <span key={a.id} className={cn('size-2 rounded-full', d === day && 'ring-1 ring-ivory')} style={{ backgroundColor: colorOf(a).strong }} />)}</span>
                      <span className="mt-1 hidden w-full space-y-0.5 sm:block">
                        {items.slice(0, 3).map((a) => (
                          <span key={a.id} className={cn('block truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium', isFaded(a.status) ? 'text-ink' : 'text-white')} style={{ backgroundColor: isFaded(a.status) ? colorOf(a).soft : colorOf(a).strong }}>{toLisbonTime(new Date(a.starts_at))} {clientById.get(a.client_id)?.full_name.split(' ')[0]}</span>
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
      {view === 'mes' && (
        <DayAgenda
          day={day}
          items={byDay.get(day) ?? []}
          now={now}
          clientName={(id) => clientById.get(id)?.full_name ?? 'Cliente'}
          onSelect={setSelected}
          onNew={(time) => qa.openAppointment({ defaults: { date: day >= today ? day : today, time } })}
          onOpenDay={() => setView('dia')}
        />
      )}

      <ServiceLegend items={visible} className="mt-4" />

      <AppointmentSheet appointment={selected ? appointments.find((a) => a.id === selected.id) ?? selected : null} onClose={() => setSelected(null)} clientById={clientById} now={now} />
    </div>
  )
}
