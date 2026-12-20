import { useEffect, useRef, type MouseEvent } from 'react'
import { BellRing, CheckCheck, Plus } from 'lucide-react'
import { confirmationState, dayHourRange, formatDuration, freeSlots, lisbonMinutes, minutesToTime, reminderState } from '@/domain/agenda'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import { todayISO, toLisbonTime } from '@/lib/dates'
import { cn } from '@/lib/cn'
import type { Appointment } from '@/lib/types'
import { isFaded, useAppointmentColor } from './serviceColors'


/** "Ana Silva Costa" → "Ana C." (modo discreto, para ecrãs visíveis a outras clientes). */
export function discreetName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/)
  if (parts.length < 2) return parts[0] ?? ''
  return `${parts[0]} ${parts[parts.length - 1][0]}.`
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Grelha de um dia com as marcações posicionadas por hora.
 * Tocar num espaço livre sugere uma nova marcação nesse horário.
 */
export function DayTimeline({
  day,
  items,
  clientName,
  now,
  onSelect,
  onEmptySlot,
  hourHeight = 72,
  showMessages = true,
  scrollToNow = false,
  showFree = true,
  className,
}: {
  day: string
  items: Appointment[]
  clientName: (clientId: string) => string
  now: Date
  onSelect: (a: Appointment) => void
  onEmptySlot?: (time: string) => void
  hourHeight?: number
  showMessages?: boolean
  scrollToNow?: boolean
  /** Mostra os períodos livres (toque para marcar nesse horário). */
  showFree?: boolean
  className?: string
}) {
  const { start, end } = dayHourRange(items)
  const isToday = day === todayISO(now)
  const nowMin = lisbonMinutes(now)
  const top = (minutes: number) => ((minutes - start * 60) / 60) * hourHeight
  const colorOf = useAppointmentColor()
  const nowRef = useRef<HTMLDivElement>(null)
  const scrolled = useRef(false)

  useEffect(() => {
    if (!scrollToNow || scrolled.current || !nowRef.current) return
    scrolled.current = true
    // Desloca só a área da grelha (nunca a página inteira, para não esconder o painel lateral).
    let box = nowRef.current.parentElement
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
    if (box && box !== document.documentElement && box !== document.body) {
      const line = nowRef.current.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
      box.scrollTop = Math.max(0, line - box.clientHeight / 2)
    }
  }, [scrollToNow, isToday])

  const onGridClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onEmptySlot || (e.target as HTMLElement).closest('[data-appointment], [data-free]')) return
    const rect = e.currentTarget.getBoundingClientRect()
    const minutes = start * 60 + ((e.clientY - rect.top) / hourHeight) * 60
    const snapped = Math.max(start * 60, Math.min(end * 60 - 15, Math.floor(minutes / 15) * 15))
    onEmptySlot(`${pad(Math.floor(snapped / 60))}:${pad(snapped % 60)}`)
  }

  const hours = Array.from({ length: end - start + 1 }, (_, i) => start + i)

  return (
    <div
      className={cn('relative', onEmptySlot && 'cursor-copy', className)}
      style={{ height: (end - start) * hourHeight + 12 }}
      onClick={onGridClick}
      role="grid"
      aria-label="Grelha do dia"
    >
      {hours.map((h) => (
        <div key={h} className="pointer-events-none absolute inset-x-0 flex items-center" style={{ top: top(h * 60) }}>
          <span className="tabular w-14 shrink-0 -translate-y-px pr-3 text-right text-[13px] font-medium text-ink-faint">{pad(h)}:00</span>
          <span className="h-px flex-1 bg-line" />
        </div>
      ))}
      {hours.slice(0, -1).map((h) => (
        <div key={`h${h}`} className="pointer-events-none absolute right-0 left-14 border-t border-dashed border-line/60" style={{ top: top(h * 60 + 30) }} />
      ))}

      <div className="absolute inset-y-0 right-1 left-14 pl-2">
        {showFree && onEmptySlot && freeSlots(items, day, now).map((f) => {
          const height = ((f.end - f.start) / 60) * hourHeight - 3
          return (
            <button
              key={f.start}
              type="button"
              data-free
              onClick={() => onEmptySlot(minutesToTime(f.start))}
              className={cn(
                'absolute inset-x-0 flex items-start gap-1.5 overflow-hidden rounded-xl border border-dashed border-success/40 bg-success-soft/35 px-3 text-left text-success transition-colors hover:bg-success-soft/70 active:bg-success-soft',
                height < 40 ? 'items-center py-0.5' : 'py-2',
              )}
              style={{ top: top(f.start) + 1.5, height }}
              aria-label={`Livre das ${minutesToTime(f.start)} às ${minutesToTime(f.end)}. Marcar.`}
            >
              <Plus className="mt-px size-3.5 shrink-0" />
              <span className="truncate text-[12px] font-semibold">
                Livre · {minutesToTime(f.start)}–{minutesToTime(f.end)} <span className="font-normal opacity-80">({formatDuration(f.end - f.start)})</span>
              </span>
            </button>
          )
        })}
        {items.map((a) => {
          const s = new Date(a.starts_at)
          const startMin = lisbonMinutes(s)
          const height = Math.max((a.duration_minutes / 60) * hourHeight - 3, 30)
          const compact = height < 58
          const st = APPOINTMENT_STATUS[a.status as AppointmentStatus]
          const running = isToday && a.status !== 'cancelled' && a.status !== 'no_show' && startMin <= nowMin && nowMin < startMin + a.duration_minutes
          const reminder = showMessages ? reminderState(a, now) : 'none'
          const confirmation = showMessages ? confirmationState(a, now) : 'none'
          const color = colorOf(a)
          // Por fazer: cor cheia com texto branco. Feita/desmarcada: tom claro com a cor só na margem.
          const solid = !isFaded(a.status)
          const off = a.status === 'cancelled' || a.status === 'no_show'
          return (
            <button
              key={a.id}
              type="button"
              data-appointment
              onClick={() => onSelect(a)}
              className={cn(
                'absolute inset-x-0 flex overflow-hidden rounded-xl border-l-4 px-3 text-left shadow-soft transition-transform active:scale-[0.99]',
                compact ? 'items-center gap-2 py-1' : 'flex-col justify-start gap-0.5 py-2',
                solid ? 'text-white' : 'text-ink',
                off && 'opacity-60',
                running && 'ring-2 ring-ink ring-offset-2 ring-offset-ivory',
              )}
              style={{ top: top(startMin) + 1.5, height, backgroundColor: solid ? color.strong : color.soft, borderLeftColor: solid ? 'rgba(0,0,0,0.18)' : color.strong }}
            >
              <span className={cn('flex min-w-0 items-center gap-2', !compact && 'w-full')}>
                <span className="tabular shrink-0 text-[13px] font-semibold">{toLisbonTime(s)}</span>
                <span className={cn('truncate font-semibold', compact ? 'text-[15px]' : 'text-[16px]', off && 'line-through')}>{clientName(a.client_id)}</span>
                {!compact && <span className={cn('ml-auto shrink-0 text-[12px] font-medium', solid ? 'text-white/85' : 'text-ink-soft')}>{running ? 'A decorrer' : st.label}</span>}
              </span>
              <span className={cn('truncate', solid ? 'text-white/85' : 'text-ink-soft', compact ? 'text-[13px]' : 'text-[14px]')}>
                {a.service_name}{!compact && ` · ${a.duration_minutes} min`}
              </span>
              {!compact && showMessages && (reminder === 'due' || confirmation === 'sent' || reminder === 'sent') && (
                <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
                  {reminder === 'due' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-warning px-2 py-0.5 text-[11px] font-semibold text-white">
                      <BellRing className="size-3" /> Enviar lembrete
                    </span>
                  )}
                  {reminder === 'sent' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-medium text-success"><CheckCheck className="size-3" /> Lembrete</span>
                  ) : confirmation === 'sent' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-medium text-success"><CheckCheck className="size-3" /> Confirmação</span>
                  ) : null}
                </span>
              )}
              {compact && reminder === 'due' && <BellRing className={cn('ml-auto size-4 shrink-0', solid ? 'text-white' : 'text-warning')} aria-label="Enviar lembrete" />}
            </button>
          )
        })}
      </div>

      {isToday && nowMin >= start * 60 && nowMin <= end * 60 && (
        <div ref={nowRef} className="pointer-events-none absolute right-0 left-0 z-10 flex items-center" style={{ top: top(nowMin) }} aria-label={`Agora, ${toLisbonTime(now)}`}>
          <span className="tabular w-14 -translate-y-px pr-1.5 text-right">
            <span className="rounded-full bg-danger px-1.5 py-0.5 text-[11px] font-bold text-white">{toLisbonTime(now)}</span>
          </span>
          <span className="size-2.5 -translate-x-1 rounded-full bg-danger" />
          <span className="h-0.5 flex-1 -translate-x-1 bg-danger" />
        </div>
      )}
    </div>
  )
}
