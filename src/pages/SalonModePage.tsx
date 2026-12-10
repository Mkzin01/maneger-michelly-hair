import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, CalendarPlus, ChevronLeft, ChevronRight, Eye, EyeOff, LogOut, Wifi, WifiOff } from 'lucide-react'
import { useAppointments, useClients } from '@/data/hooks'
import { currentAndNext, formatCountdown, isActiveStatus, reminderState } from '@/domain/agenda'
import type { AppointmentMessageKind } from '@/domain/messages'
import { addDays, formatDateLong, todayISO, toLisbonDate, toLisbonTime } from '@/lib/dates'
import { formatEuro } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { useNow } from '@/hooks/useNow'
import { useWakeLock } from '@/hooks/useWakeLock'
import { Logo } from '@/components/layout/Logo'
import { Button, IconButton } from '@/components/ui/Button'
import { Card, PageLoader } from '@/components/ui/misc'
import { useQuickActions } from '@/components/quickActionsContext'
import { DayTimeline, discreetName } from '@/components/agenda/DayTimeline'
import { AppointmentSheet } from '@/components/agenda/AppointmentSheet'
import { AppointmentMessageModal } from '@/components/agenda/AppointmentMessageModal'
import { cn } from '@/lib/cn'

const REFRESH_MS = 30_000
const IDLE_RETURN_MS = 3 * 60_000
const PRIVACY_KEY = 'mh-salao-discreto'

/**
 * Modo salão: agenda do dia em ecrã inteiro para deixar aberta no iPad.
 * Atualiza sozinha, mantém o ecrã ligado quando o iPad o permite e volta ao dia
 * de hoje depois de alguns minutos sem utilização.
 */
export default function SalonModePage() {
  const now = useNow(15_000)
  const today = todayISO(now)
  const [day, setDay] = useState(today)
  const navigate = useNavigate()
  const qa = useQuickActions()
  const wake = useWakeLock(true)
  const { data: appointments = [], isLoading, isError, dataUpdatedAt } = useAppointments({ refetchInterval: REFRESH_MS })
  const { data: clients = [] } = useClients()
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [message, setMessage] = useState<{ a: Appointment; kind: AppointmentMessageKind } | null>(null)
  const [discreet, setDiscreet] = useState(() => localStorage.getItem(PRIVACY_KEY) !== '0')

  useEffect(() => { localStorage.setItem(PRIVACY_KEY, discreet ? '1' : '0') }, [discreet])

  // À meia-noite passa para o novo dia; sem toques durante 3 minutos volta a hoje.
  const previousToday = useRef(today)
  const lastTouch = useRef(Date.now())
  useEffect(() => {
    const touch = () => { lastTouch.current = Date.now() }
    window.addEventListener('pointerdown', touch)
    return () => window.removeEventListener('pointerdown', touch)
  }, [])
  useEffect(() => {
    if (previousToday.current !== today) {
      setDay((d) => (d === previousToday.current ? today : d))
      previousToday.current = today
    }
    if (day !== today && !selected && !message && Date.now() - lastTouch.current > IDLE_RETURN_MS) setDay(today)
  }, [now, today, day, selected, message])

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const nameOf = (id: string) => {
    const full = clientById.get(id)?.full_name ?? 'Cliente'
    return discreet ? discreetName(full) : full
  }

  const byDay = (d: string) => appointments.filter((a) => a.status !== 'cancelled' && toLisbonDate(new Date(a.starts_at)) === d)
  const dayItems = byDay(day)
  const todayItems = day === today ? dayItems : byDay(today)
  const { current, next } = currentAndNext(todayItems, now)
  const reminders = todayItems.filter((a) => reminderState(a, now) === 'due' && clientById.get(a.client_id)?.phone)
  const summary = {
    total: dayItems.filter((a) => isActiveStatus(a.status) || a.status === 'completed').length,
    done: dayItems.filter((a) => a.status === 'completed').length,
    expected: dayItems.filter((a) => isActiveStatus(a.status) || a.status === 'completed').reduce((s, a) => s + (Number(a.expected_price) || 0), 0),
  }

  const live = (a: Appointment | null) => (a ? appointments.find((x) => x.id === a.id) ?? a : null)

  if (isLoading) return <PageLoader />

  return (
    <div className="min-h-dvh bg-ivory">
      <header className="pt-safe sticky top-0 z-20 border-b border-ink/[0.06] bg-ivory/85 backdrop-blur-xl backdrop-saturate-150">
        <div className="px-safe flex h-16 items-center gap-2 lg:gap-3 lg:px-6">
          <Logo variant="mark" className="mr-1 hidden h-8 sm:block" />
          <IconButton label="Dia anterior" variant="secondary" onClick={() => setDay(addDays(day, -1))}><ChevronLeft className="size-5" /></IconButton>
          <IconButton label="Dia seguinte" variant="secondary" onClick={() => setDay(addDays(day, 1))}><ChevronRight className="size-5" /></IconButton>
          {day !== today && <Button size="sm" variant="secondary" onClick={() => setDay(today)}>Hoje</Button>}
          <h1 className="ml-1 min-w-0 truncate text-[19px] font-bold first-letter:uppercase lg:text-[22px]">
            {day === today ? 'Hoje · ' : ''}{formatDateLong(day)}
          </h1>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span
              className={cn('hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium md:inline-flex', isError ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success')}
              title="A agenda atualiza-se sozinha a cada 30 segundos"
            >
              {isError ? <WifiOff className="size-3.5" /> : <Wifi className="size-3.5" />}
              {isError ? 'Sem ligação' : `Atualizado ${toLisbonTime(new Date(dataUpdatedAt || Date.now()))}`}
            </span>
            <IconButton label={discreet ? 'Mostrar nomes completos' : 'Mostrar só o primeiro nome'} variant="secondary" onClick={() => setDiscreet((v) => !v)}>
              {discreet ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </IconButton>
            <Button icon={<CalendarPlus className="size-5" />} onClick={() => qa.openAppointment({ defaults: { date: day >= today ? day : today } })}>
              <span className="hidden sm:inline">Nova marcação</span>
            </Button>
            <IconButton label="Sair do modo salão" variant="secondary" onClick={() => navigate('/agenda')}><LogOut className="size-5" /></IconButton>
          </div>
        </div>
      </header>

      <main className="px-safe grid gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] lg:px-6 lg:py-5">
        {/* Painel lateral: hora, agora, a seguir, lembretes e resumo */}
        <aside className="grid content-start gap-4 sm:grid-cols-2 lg:order-2 lg:grid-cols-1">
          <div className="min-w-0 rounded-3xl bg-ink p-5 text-white shadow-soft">
            <p className="tabular text-[56px] leading-none font-bold tracking-tight">{toLisbonTime(now)}</p>
            <p className="mt-2 text-[15px] text-white/70 first-letter:uppercase">{formatDateLong(today)}</p>
            {wake !== 'active' && (
              <p className="mt-3 text-[12px] leading-snug text-white/55">
                Para o ecrã não se desligar: Definições do iPad › Ecrã e brilho › Bloqueio automático › Nunca.
              </p>
            )}
          </div>

          {day === today && (
            <Card className="p-5">
              <p className="text-[13px] font-semibold tracking-wide text-ink-faint uppercase">Agora</p>
              {current ? (
                <button className="mt-2 block w-full text-left" onClick={() => setSelected(current)}>
                  <p className="truncate text-[20px] font-bold">{nameOf(current.client_id)}</p>
                  <p className="truncate text-[15px] text-ink-soft">{current.service_name} · até {toLisbonTime(new Date(current.ends_at))}</p>
                  <Progress start={current.starts_at} end={current.ends_at} now={now} />
                </button>
              ) : (
                <p className="mt-2 text-[15px] text-ink-soft">Sem atendimento a decorrer.</p>
              )}
              <div className="my-4 h-px bg-line/70" />
              <p className="text-[13px] font-semibold tracking-wide text-ink-faint uppercase">A seguir</p>
              {next ? (
                <button className="mt-2 block w-full text-left" onClick={() => setSelected(next)}>
                  <p className="flex items-baseline gap-2">
                    <span className="tabular text-[20px] font-bold">{toLisbonTime(new Date(next.starts_at))}</span>
                    <span className="text-[14px] font-medium text-rose-700">{formatCountdown((new Date(next.starts_at).getTime() - now.getTime()) / 60000)}</span>
                  </p>
                  <p className="truncate text-[17px] font-semibold">{nameOf(next.client_id)}</p>
                  <p className="truncate text-[15px] text-ink-soft">{next.service_name}</p>
                </button>
              ) : (
                <p className="mt-2 text-[15px] text-ink-soft">Não há mais marcações hoje.</p>
              )}
            </Card>
          )}

          {reminders.length > 0 && (
            <div className="min-w-0 rounded-3xl border border-warning/30 bg-warning-soft p-5 shadow-soft sm:col-span-2 lg:col-span-1">
              <p className="flex items-center gap-2 text-[13px] font-semibold tracking-wide text-warning uppercase"><BellRing className="size-4" /> Lembretes por enviar</p>
              <ul className="mt-3 space-y-2">
                {reminders.map((a) => (
                  <li key={a.id} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{nameOf(a.client_id)}</span>
                      <span className="block text-[13px] text-ink-soft">{toLisbonTime(new Date(a.starts_at))} · {formatCountdown((new Date(a.starts_at).getTime() - now.getTime()) / 60000)}</span>
                    </span>
                    <Button size="sm" onClick={() => setMessage({ a, kind: 'lembrete_marcacao' })}>Enviar</Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Card className="p-5 sm:col-span-2 lg:col-span-1">
            <p className="text-[13px] font-semibold tracking-wide text-ink-faint uppercase">{day === today ? 'Resumo de hoje' : 'Resumo do dia'}</p>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div><dt className="text-[12px] text-ink-faint">Marcações</dt><dd className="tabular text-[24px] font-bold">{summary.total}</dd></div>
              <div><dt className="text-[12px] text-ink-faint">Concluídas</dt><dd className="tabular text-[24px] font-bold">{summary.done}</dd></div>
              <div><dt className="text-[12px] text-ink-faint">Previsto</dt><dd className="tabular text-[20px] leading-9 font-bold">{formatEuro(summary.expected)}</dd></div>
            </dl>
          </Card>
        </aside>

        {/* Grelha do dia */}
        <Card className="min-w-0 overflow-hidden lg:order-1">
          <div className="flex items-center justify-between gap-3 border-b border-line/60 px-5 py-3">
            <p className="text-[15px] font-semibold">{dayItems.length ? `${dayItems.length} marcaç${dayItems.length === 1 ? 'ão' : 'ões'}` : 'Dia livre'}</p>
            <p className="text-[13px] text-ink-faint">Toque num horário livre para marcar</p>
          </div>
          <div className="overflow-y-auto overscroll-contain px-3 pt-4 pb-2 md:max-lg:max-h-[58dvh] lg:h-[calc(100dvh-4rem-env(safe-area-inset-top)-5.5rem)]">
            <DayTimeline
              day={day}
              items={dayItems}
              now={now}
              clientName={nameOf}
              onSelect={setSelected}
              onEmptySlot={(time) => qa.openAppointment({ defaults: { date: day, time } })}
              hourHeight={84}
              scrollToNow
            />
          </div>
        </Card>
      </main>

      <AppointmentSheet appointment={live(selected)} onClose={() => setSelected(null)} clientById={clientById} now={now} returnTo="/salao" />
      <AppointmentMessageModal
        open={!!message}
        onClose={() => setMessage(null)}
        appointment={live(message?.a ?? null)}
        client={message ? clientById.get(message.a.client_id) : null}
        kind={message?.kind ?? 'lembrete_marcacao'}
      />
    </div>
  )
}

function Progress({ start, end, now }: { start: string; end: string; now: Date }) {
  const s = new Date(start).getTime()
  const e = new Date(end).getTime()
  const pct = Math.min(100, Math.max(0, ((now.getTime() - s) / (e - s)) * 100))
  return (
    <span className="mt-3 block h-2 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <span className="block h-full rounded-full bg-rose-500 transition-[width] duration-700" style={{ width: `${pct}%` }} />
    </span>
  )
}
