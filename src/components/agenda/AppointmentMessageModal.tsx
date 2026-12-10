import { useEffect, useState } from 'react'
import { CheckCircle2, Copy, MessageCircle, Send } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Form'
import { useToast } from '@/components/ui/Toast'
import { useMarkAppointmentMessage, useProfile } from '@/data/hooks'
import { generateAppointmentMessage, type AppointmentMessageKind, type TemplateKey } from '@/domain/messages'
import { formatDateTime, toLisbonDate, toLisbonTime } from '@/lib/dates'
import { formatPhone, whatsappLink } from '@/lib/phone'
import type { Appointment, Client } from '@/lib/types'

const COPY: Record<AppointmentMessageKind, { title: string; sentLabel: string; field: 'confirmation_sent_at' | 'reminder_sent_at'; mark: 'confirmation' | 'reminder' }> = {
  confirmacao_marcacao: { title: 'Confirmação da marcação', sentLabel: 'Confirmação enviada', field: 'confirmation_sent_at', mark: 'confirmation' },
  lembrete_marcacao: { title: 'Lembrete da marcação', sentLabel: 'Lembrete enviado', field: 'reminder_sent_at', mark: 'reminder' },
}

/**
 * Prepara a mensagem de confirmação ou de lembrete de uma marcação.
 * Nada é enviado automaticamente: abre o WhatsApp com o texto preenchido e,
 * depois de a Michelly confirmar que enviou, fica registado na marcação.
 */
export function AppointmentMessageModal({
  open,
  onClose,
  appointment,
  client,
  kind,
  heading,
}: {
  open: boolean
  onClose: () => void
  appointment: Appointment | null
  client: Pick<Client, 'full_name' | 'phone'> | null | undefined
  kind: AppointmentMessageKind
  /** Título alternativo (ex.: logo após criar a marcação). */
  heading?: { title: string; description: string }
}) {
  const { data: profile } = useProfile()
  const mark = useMarkAppointmentMessage()
  const toast = useToast()
  const [text, setText] = useState('')
  const [step, setStep] = useState<'compose' | 'confirm'>('compose')
  const meta = COPY[kind]

  useEffect(() => {
    if (!open || !appointment || !client) return
    const start = new Date(appointment.starts_at)
    setStep('compose')
    setText(
      generateAppointmentMessage(
        kind,
        {
          clientName: client.full_name,
          salonName: profile?.salon_name ?? 'Michelly Hair',
          serviceName: appointment.service_name,
          appointmentDate: toLisbonDate(start),
          appointmentTime: toLisbonTime(start),
        },
        (profile?.message_templates ?? {}) as Partial<Record<TemplateKey, string>>,
      ),
    )
  }, [open, appointment, client, kind, profile])

  if (!appointment) return null
  const sentAt = appointment[meta.field] as string | null | undefined

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Mensagem copiada.')
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.')
    }
  }

  const openWhatsApp = () => {
    if (!client?.phone) return
    window.open(whatsappLink(client.phone, text), '_blank', 'noopener')
    setStep('confirm')
  }

  const confirmSent = async () => {
    const ok = await mark.mutateAsync({ id: appointment.id, kind: meta.mark, sent: true }).catch(() => null)
    if (ok) onClose()
  }

  if (step === 'confirm') {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title="A mensagem foi enviada?"
        description="Confirme depois de enviar no WhatsApp. Só assim fica registado na marcação."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setStep('compose')}>Ainda não</Button>
            <Button icon={<CheckCircle2 className="size-4" />} loading={mark.isPending} onClick={confirmSent}>Sim, foi enviada</Button>
          </>
        }
      >
        <div className="rounded-2xl rounded-tl-sm bg-[#e7f8dc] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap shadow-soft">{text}</div>
      </Modal>
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={heading?.title ?? meta.title}
      description={heading?.description ?? `${client?.full_name ?? 'Cliente'}${client?.phone ? ` · ${formatPhone(client.phone)}` : ''}`}
      size="sm"
      footer={
        <>
          {heading && <Button variant="ghost" onClick={onClose}>Agora não</Button>}
          <Button variant="secondary" icon={<Copy className="size-4" />} onClick={copy} disabled={!text}>Copiar</Button>
          <Button icon={<Send className="size-4" />} onClick={openWhatsApp} disabled={!client?.phone || !text}>Abrir WhatsApp</Button>
        </>
      }
    >
      <div className="space-y-3">
        {sentAt && (
          <p className="flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-2.5 text-sm text-success">
            <CheckCircle2 className="size-4 shrink-0" /> {meta.sentLabel} em {formatDateTime(sentAt)}. Pode reenviar se for preciso.
          </p>
        )}
        {!client?.phone && (
          <p className="flex items-center gap-2 rounded-2xl bg-warning-soft px-4 py-2.5 text-sm text-warning">
            <MessageCircle className="size-4 shrink-0" /> A cliente não tem telefone na ficha. Pode copiar o texto e enviar por outro meio.
          </p>
        )}
        <Textarea label="Mensagem" value={text} onChange={(e) => setText(e.target.value)} rows={5} />
        <p className="text-[13px] text-ink-faint">Nada é enviado automaticamente: o WhatsApp abre com o texto preenchido para rever e enviar.</p>
      </div>
    </Modal>
  )
}
