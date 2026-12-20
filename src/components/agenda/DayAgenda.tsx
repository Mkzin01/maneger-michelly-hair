import { CalendarDays, History, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { formatDuration, freeSlots, lisbonMinutes, minutesToTime } from '@/domain/agenda'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import { formatDateLong, toLisbonTime, todayISO } from '@/lib/dates'
import { formatEuro } from '@/lib/format'
import { Badge, Card } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import type { Appointment } from '@/lib/types'
import { useAppointmentColor } from './serviceColors'


type Row = { kind: 'appt'; at: number; a: Appointment } | { kind: 'free'; at: number; end: number }

/**
 * Resumo de um dia (por baixo do calendário mensal): o que está marcado, a que horas,
 * quanto tempo demora, e os períodos livres — tocar num período livre cria uma marcação.
 */
export function DayAgenda({
  day,
  items,
  now,
  clientName,
  onSelect,
  onNew,
  onOpenDay,
}: {
  day: string
  items: Appointment[]
  now: Date
  clientName: (clientId: string) => string
  onSelect: (a: Appointment) => void
  onNew: (time?: string) => void
  onOpenDay: () => void
}) {
  const sorted = [...items].sort((x, y) => x.starts_at.localeCompare(y.starts_at))
  const free = freeSlots(sorted, day, now)
  const rows: Row[] = [
    ...sorted.map((a) => ({ kind: 'appt' as const, at: lisbonMinutes(new Date(a.starts_at)), a })),
    ...free.map((f) => ({ kind: 'free' as const, at: f.start, end: f.end })),
  ].sort((x, y) => x.at - y.at || (x.kind === 'free' ? 1 : -1))
  const busy = sorted.filter((a) => a.status !== 'cancelled' && a.status !== 'no_show').reduce((s, a) => s + a.duration_minutes, 0)
  const freeTotal = free.reduce((s, f) => s + f.end - f.start, 0)

  const navigate = useNavigate()
  const colorOf = useAppointmentColor()
  const past = day < todayISO()

  return (
    <Card id="agenda-do-dia" className="mt-4 scroll-mt-20 overflow-hidden" aria-label={`Agenda de ${formatDateLong(day)}`}>
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h3 className="text-[17px] font-semibold first-letter:uppercase">{formatDateLong(day)}</h3>
          <p className="mt-0.5 text-[13px] text-ink-faint">
            {sorted.length ? `${sorted.length} marcaç${sorted.length === 1 ? 'ão' : 'ões'} · ${formatDuration(busy)} ocupadas` : 'Sem marcações'}
            {freeTotal > 0 && ` · ${formatDuration(freeTotal)} livres`}
          </p>
        </div>
        <Button size="sm" variant="secondary" icon={<CalendarDays className="size-4" />} onClick={onOpenDay}>Ver dia</Button>
      </div>
      <ul className="divide-y divide-line/60 border-t border-line/60">
        {rows.map((r) =>
          r.kind === 'appt' ? (
            <li key={r.a.id}>
              <button onClick={() => onSelect(r.a)} className={cn('flex w-full items-stretch gap-3 px-5 py-3 text-left hover:bg-sand/50 active:bg-sand', (r.a.status === 'cancelled' || r.a.status === 'no_show') && 'opacity-55')}>
                <span className="tabular w-[52px] shrink-0 pt-0.5">
                  <span className="block text-[15px] font-semibold">{toLisbonTime(new Date(r.a.starts_at))}</span>
                  <span className="block text-[12px] text-ink-faint">{toLisbonTime(new Date(r.a.ends_at))}</span>
                </span>
                <span className="w-1.5 shrink-0 rounded-full" style={{ backgroundColor: colorOf(r.a).strong }} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="truncate text-[15px] font-semibold">{clientName(r.a.client_id)}</span>
                    <Badge tone={APPOINTMENT_STATUS[r.a.status as AppointmentStatus].tone} className="shrink-0">{APPOINTMENT_STATUS[r.a.status as AppointmentStatus].label}</Badge>
                  </span>
                  <span className="block truncate text-[13px] text-ink-soft">
                    <span className="font-medium" style={{ color: colorOf(r.a).strong }}>{r.a.service_name}</span> · {formatDuration(r.a.duration_minutes)}{r.a.expected_price != null ? ` · ${formatEuro(r.a.expected_price)}` : ''}
                  </span>
                  {r.a.notes && <span className="block truncate text-[12px] text-ink-faint">{r.a.notes}</span>}
                </span>
              </button>
            </li>
          ) : (
            <li key={`free-${r.at}`}>
              <button onClick={() => onNew(minutesToTime(r.at))} className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-success hover:bg-success-soft/40 active:bg-success-soft/60">
                <span className="tabular w-[52px] shrink-0 text-[13px] font-medium">{minutesToTime(r.at)}</span>
                <span className="w-1 shrink-0 self-stretch rounded-full border-l-2 border-dashed border-success/50" />
                <span className="min-w-0 flex-1 text-[14px]">
                  <span className="font-semibold">Livre</span> até às {minutesToTime(r.end)} <span className="text-success/80">({formatDuration(r.end - r.at)})</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold"><Plus className="size-4" /> Marcar</span>
              </button>
            </li>
          ),
        )}
        {rows.length === 0 && <li className="px-5 py-4 text-[14px] text-ink-faint">Dia já passou, sem marcações.</li>}
      </ul>
      {past && (
        <div className="border-t border-line/60 px-5 py-3">
          <Button size="sm" variant="ghost" className="-ml-3 text-rose-700" icon={<History className="size-4" />} onClick={() => navigate(`/atendimentos/ja-feitos?data=${day}`)}>
            Registar atendimento já feito neste dia
          </Button>
        </div>
      )}
    </Card>
  )
}
