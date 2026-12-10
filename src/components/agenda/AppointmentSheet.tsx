import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, Check, CheckCircle2, MessageCircleHeart, Pencil, Scissors, UserX, X } from 'lucide-react'
import { useSetAppointmentStatus, useTreatments } from '@/data/hooks'
import { confirmationState, formatCountdown, reminderState } from '@/domain/agenda'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import type { AppointmentMessageKind } from '@/domain/messages'
import { formatDateLong, formatDateTime, toLisbonDate, toLisbonTime } from '@/lib/dates'
import { formatEuro } from '@/lib/format'
import { formatPhone } from '@/lib/phone'
import type { Appointment, Client } from '@/lib/types'
import { Badge } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useQuickActions } from '@/components/quickActionsContext'
import { cn } from '@/lib/cn'
import { AppointmentMessageModal } from './AppointmentMessageModal'

type ClientInfo = Pick<Client, 'full_name' | 'phone'>

/** Detalhe de uma marcação com as ações do dia: confirmar, concluir, falta, mensagens à cliente. */
export function AppointmentSheet({
  appointment,
  onClose,
  clientById,
  now = new Date(),
  returnTo,
}: {
  appointment: Appointment | null
  onClose: () => void
  clientById: Map<string, ClientInfo>
  now?: Date
  /** Página a que voltar depois de registar o atendimento (ex.: modo salão). */
  returnTo?: string
}) {
  const setStatus = useSetAppointmentStatus()
  const { data: treatments = [] } = useTreatments()
  const navigate = useNavigate()
  const qa = useQuickActions()
  const [confirm, setConfirm] = useState<'cancelled' | 'no_show' | null>(null)
  const [message, setMessage] = useState<AppointmentMessageKind | null>(null)
  if (!appointment) return null
  const a = appointment
  const c = clientById.get(a.client_id)
  const st = APPOINTMENT_STATUS[a.status as AppointmentStatus]
  const active = a.status === 'scheduled' || a.status === 'confirmed'
  const treatment = treatments.find((t) => t.appointment_id === a.id)
  const conf = confirmationState(a, now)
  const rem = reminderState(a, now)
  const minutesUntil = (new Date(a.starts_at).getTime() - now.getTime()) / 60000

  const change = async (status: AppointmentStatus) => {
    await setStatus.mutateAsync({ id: a.id, status }).catch(() => null)
    setConfirm(null)
    onClose()
  }

  const complete = () => {
    onClose()
    navigate(`/atendimentos/novo?marcacao=${a.id}${returnTo ? `&voltar=${encodeURIComponent(returnTo)}` : ''}`)
  }

  return (
    <>
      <Modal
        open={!!appointment && !confirm && !message}
        onClose={onClose}
        title={c?.full_name ?? 'Marcação'}
        description={`${formatDateLong(toLisbonDate(new Date(a.starts_at)))} · ${toLisbonTime(new Date(a.starts_at))}–${toLisbonTime(new Date(a.ends_at))}`}
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            <span className="text-[15px] text-ink-soft">{a.service_name}{a.expected_price != null ? ` · ${formatEuro(a.expected_price)} previsto` : ''}</span>
          </div>
          {c?.phone && <p className="text-[15px] text-ink-soft">Telefone: {formatPhone(c.phone)}</p>}
          {a.notes && <p className="rounded-2xl bg-sand px-4 py-3 text-[15px]">{a.notes}</p>}

          <div className="grid grid-cols-2 gap-2">
            {active && (
              <Button className="col-span-2" icon={<Scissors className="size-4" />} onClick={complete}>
                Concluir e registar atendimento
              </Button>
            )}
            {treatment && <Button className="col-span-2" variant="secondary" onClick={() => { onClose(); navigate(`/atendimentos/${treatment.id}/editar`) }}>Ver atendimento</Button>}
            {a.status === 'scheduled' && <Button variant="soft" icon={<Check className="size-4" />} loading={setStatus.isPending} onClick={() => change('confirmed')}>Confirmar presença</Button>}
            {active && <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => { onClose(); qa.openAppointment({ appointment: a }) }}>Editar / reagendar</Button>}
            {active && <Button variant="secondary" icon={<UserX className="size-4" />} onClick={() => setConfirm('no_show')}>Falta</Button>}
            {active && <Button variant="secondary" className="text-danger" icon={<X className="size-4" />} onClick={() => setConfirm('cancelled')}>Cancelar</Button>}
            {(a.status === 'cancelled' || a.status === 'no_show') && <Button variant="secondary" onClick={() => change('scheduled')}>Reabrir marcação</Button>}
          </div>

          {(conf !== 'none' || rem !== 'none') && (
            <section aria-label="Mensagens à cliente" className="rounded-2xl border border-line/70 bg-white">
              <p className="px-4 pt-3 text-[13px] font-semibold tracking-wide text-ink-faint uppercase">Mensagens à cliente</p>
              <MessageRow
                icon={<MessageCircleHeart className="size-5" />}
                label="Confirmação"
                status={conf === 'sent' ? `Enviada em ${formatDateTime(a.confirmation_sent_at!)}` : conf === 'pending' ? 'Ainda não enviada' : '—'}
                done={conf === 'sent'}
                action={conf !== 'none' ? (conf === 'sent' ? 'Reenviar' : 'Enviar') : undefined}
                onAction={() => setMessage('confirmacao_marcacao')}
              />
              <MessageRow
                icon={<BellRing className="size-5" />}
                label="Lembrete no dia"
                status={
                  rem === 'sent' ? `Enviado em ${formatDateTime(a.reminder_sent_at!)}`
                    : rem === 'due' ? `A marcação é ${formatCountdown(minutesUntil)} — boa altura para lembrar`
                      : rem === 'later' ? 'Aparece como pendente nas 2 horas antes'
                        : '—'
                }
                done={rem === 'sent'}
                highlight={rem === 'due'}
                action={rem !== 'none' ? (rem === 'sent' ? 'Reenviar' : 'Enviar') : undefined}
                onAction={() => setMessage('lembrete_marcacao')}
              />
            </section>
          )}

          <Button variant="ghost" className="w-full" onClick={() => { onClose(); navigate(`/clientes/${a.client_id}`) }}>Abrir ficha da cliente</Button>
        </div>
      </Modal>

      <AppointmentMessageModal
        open={!!message}
        onClose={() => setMessage(null)}
        appointment={a}
        client={c}
        kind={message ?? 'confirmacao_marcacao'}
      />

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

function MessageRow({ icon, label, status, done, highlight, action, onAction }: {
  icon: ReactNode
  label: string
  status: string
  done?: boolean
  highlight?: boolean
  action?: string
  onAction: () => void
}) {
  return (
    <div className={cn('flex items-center gap-3 px-4 py-3', highlight && 'bg-warning-soft/60')}>
      <span className={cn('shrink-0', done ? 'text-success' : highlight ? 'text-warning' : 'text-ink-faint')}>{done ? <CheckCircle2 className="size-5" /> : icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        <span className="block text-[13px] text-ink-faint">{status}</span>
      </span>
      {action && <Button size="sm" variant={highlight ? 'primary' : done ? 'ghost' : 'secondary'} onClick={onAction}>{action}</Button>}
    </div>
  )
}
