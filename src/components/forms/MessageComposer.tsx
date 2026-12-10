import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Copy, MessageCircle, RefreshCw, Send } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Select, Switch, Textarea } from '@/components/ui/Form'
import { Badge } from '@/components/ui/misc'
import { ClientPicker } from '@/components/ClientPicker'
import { useClients, useProfile, useSaveContact, useTreatments } from '@/data/hooks'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { MAINTENANCE_STATUS } from '@/domain/maintenance'
import { ALL_SERVICES, contactReasonFor, generateMessage, type TemplateKey } from '@/domain/messages'
import { CONTACT_CHANNEL, type ContactChannel } from '@/domain/constants'
import { daysBetween, formatDate } from '@/lib/dates'
import { formatPhone, whatsappLink } from '@/lib/phone'
import { useToast } from '@/components/ui/Toast'

export function MessageComposerModal({
  open,
  onClose,
  clientId: initialClientId,
  serviceId: initialServiceId,
}: {
  open: boolean
  onClose: () => void
  clientId?: string | null
  serviceId?: string | null
}) {
  const { data: clients = [] } = useClients()
  const { data: profile } = useProfile()
  const { data: treatments = [] } = useTreatments()
  const { rows, today } = useMaintenanceRows()
  const saveContact = useSaveContact()
  const toast = useToast()

  const [clientId, setClientId] = useState<string | null>(null)
  const [serviceId, setServiceId] = useState<string>('')
  const [mentionAvailability, setMentionAvailability] = useState(false)
  const [text, setText] = useState('')
  const [edited, setEdited] = useState(false)
  const [step, setStep] = useState<'compose' | 'confirm' | 'done'>('compose')
  const [channel, setChannel] = useState<ContactChannel>('whatsapp')

  useEffect(() => {
    if (!open) return
    setClientId(initialClientId ?? null)
    setServiceId(initialServiceId ?? '')
    setMentionAvailability(false)
    setEdited(false)
    setStep('compose')
    setChannel('whatsapp')
  }, [open, initialClientId, initialServiceId])

  const client = clients.find((c) => c.id === clientId) ?? null
  const clientRows = useMemo(() => rows.filter((r) => r.clientId === clientId), [rows, clientId])
  // Ciclos que pedem atenção (para a mensagem única sobre vários serviços).
  const attention = useMemo(() => clientRows.filter((r) => r.result.status !== 'em_dia'), [clientRows])

  // Escolhe o ciclo mais urgente se nenhum serviço foi indicado.
  useEffect(() => {
    if (!open || !clientId) return
    if (serviceId === ALL_SERVICES && attention.length > 1) return
    if (serviceId && serviceId !== ALL_SERVICES && clientRows.some((r) => r.serviceId === serviceId)) return
    setServiceId(clientRows[0]?.serviceId ?? '')
  }, [open, clientId, clientRows, attention, serviceId])

  const combined = serviceId === ALL_SERVICES && attention.length > 1 ? attention : null
  const row = combined ? null : clientRows.find((r) => r.serviceId === serviceId) ?? null

  // Último atendimento concluído (para clientes sem ciclo de manutenção).
  const lastTreatment = useMemo(
    () => treatments.find((t) => t.client_id === clientId && t.status === 'completed') ?? null,
    [treatments, clientId],
  )

  const generated = useMemo(() => {
    if (!client) return null
    const salonName = profile?.salon_name ?? 'Michelly Hair'
    const custom = (profile?.message_templates ?? {}) as Partial<Record<TemplateKey, string>>
    if (combined) {
      // "Desde a tua última visita": o atendimento mais recente entre os serviços em falta.
      const latest = combined.reduce((a, b) => (b.result.daysSince < a.result.daysSince ? b : a))
      return generateMessage(
        {
          clientName: client.full_name,
          salonName,
          services: combined.map((r) => r.serviceName),
          daysSince: latest.result.daysSince,
          lastTreatmentOn: latest.lastTreatmentOn,
          status: combined[0].result.status,
          mentionAvailability,
        },
        custom,
      )
    }
    if (row) {
      return generateMessage(
        {
          clientName: client.full_name,
          salonName,
          serviceName: row.serviceName,
          serviceCategory: row.serviceCategory,
          daysSince: row.result.daysSince,
          lastTreatmentOn: row.lastTreatmentOn,
          dueOn: row.result.dueOn,
          status: row.result.status,
          mentionAvailability,
        },
        custom,
      )
    }
    return generateMessage(
      {
        clientName: client.full_name,
        salonName,
        serviceName: lastTreatment?.service_name,
        serviceCategory: lastTreatment?.service_category,
        daysSince: lastTreatment ? daysBetween(lastTreatment.performed_on, today) : null,
        lastTreatmentOn: lastTreatment?.performed_on,
        mentionAvailability,
      },
      custom,
    )
  }, [client, row, combined, profile, mentionAvailability, lastTreatment, today])

  useEffect(() => {
    if (generated && !edited) setText(generated.text)
  }, [generated, edited])

  const canSend = !!client?.phone && !!client?.marketing_consent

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
    setChannel('whatsapp')
    setStep('confirm')
  }

  const registerContact = async () => {
    if (!client) return
    const ok = await saveContact
      .mutateAsync({
        values: {
          client_id: client.id,
          service_id: row?.serviceId ?? null,
          reason: contactReasonFor((row ?? combined?.[0])?.result.status ?? null),
          message: text,
          channel,
          status: 'contactada',
          contacted_at: new Date().toISOString(),
        },
      })
      .catch(() => null)
    if (ok) setStep('done')
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Mensagem personalizada"
      description="Gerada com os dados reais da ficha. Reveja, edite e envie manualmente."
      footer={
        step === 'compose' ? (
          <>
            <Button variant="secondary" icon={<Copy className="size-4" />} onClick={copy} disabled={!text}>Copiar</Button>
            <Button variant="secondary" onClick={() => setStep('confirm')} disabled={!client || !text}>Registar contacto</Button>
            <Button icon={<MessageCircle className="size-4" />} onClick={openWhatsApp} disabled={!canSend || !text} className="bg-[#25D366] text-white hover:bg-[#1fb257]">
              Abrir WhatsApp
            </Button>
          </>
        ) : step === 'confirm' ? (
          <>
            <Button variant="secondary" onClick={() => setStep('compose')}>Não enviei</Button>
            <Button icon={<Send className="size-4" />} onClick={registerContact} loading={saveContact.isPending}>Sim, registar contacto</Button>
          </>
        ) : (
          <Button onClick={onClose}>Concluir</Button>
        )
      }
    >
      {step === 'done' ? (
        <div className="flex flex-col items-center py-8 text-center animate-scale-in">
          <CheckCircle2 className="size-12 text-success" />
          <p className="mt-3 font-display text-2xl font-semibold">Contacto registado</p>
          <p className="mt-1 max-w-sm text-sm text-ink-soft">
            Quando a {client?.full_name.split(' ')[0]} responder ou marcar, atualize o estado no histórico de contactos.
          </p>
        </div>
      ) : step === 'confirm' ? (
        <div className="grid gap-4">
          <p className="text-[15px] leading-relaxed text-ink-soft">
            Confirma que enviou a mensagem a <strong className="text-ink">{client?.full_name}</strong>? O contacto só fica registado como realizado após a sua confirmação.
          </p>
          <Select label="Canal utilizado" value={channel} onChange={(e) => setChannel(e.target.value as ContactChannel)}>
            {Object.entries(CONTACT_CHANNEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <div className="rounded-2xl bg-sand px-4 py-3 text-sm whitespace-pre-wrap text-ink-soft">{text}</div>
        </div>
      ) : (
        <div className="grid gap-4">
          <ClientPicker value={clientId} onChange={(id) => { setClientId(id); setServiceId(''); setEdited(false) }} />

          {client && clientRows.length > 0 && (
            <Select
              label="Ciclo de manutenção"
              value={serviceId}
              onChange={(e) => { setServiceId(e.target.value); setEdited(false) }}
            >
              {attention.length > 1 && (
                <option value={ALL_SERVICES}>Todos em falta ({attention.length})</option>
              )}
              {clientRows.map((r) => (
                <option key={r.serviceId} value={r.serviceId}>
                  {r.serviceName} — {MAINTENANCE_STATUS[r.result.status].label} ({r.result.daysSince} dias)
                </option>
              ))}
            </Select>
          )}

          {client && row && (
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
              <Badge tone={MAINTENANCE_STATUS[row.result.status].tone}>{MAINTENANCE_STATUS[row.result.status].label}</Badge>
              <span>Último: {formatDate(row.lastTreatmentOn)}</span>
              <span>·</span>
              <span>{row.result.daysSince} dias</span>
              <span>·</span>
              <span>Prevista: {formatDate(row.result.dueOn)}</span>
            </div>
          )}
          {client && combined && (
            <ul className="grid gap-1.5 text-[13px] text-ink-soft">
              {combined.map((r) => (
                <li key={r.serviceId} className="flex flex-wrap items-center gap-2">
                  <Badge tone={MAINTENANCE_STATUS[r.result.status].tone}>{MAINTENANCE_STATUS[r.result.status].label}</Badge>
                  <span className="font-medium text-ink">{r.serviceName}</span>
                  <span>· {r.result.daysSince} dias</span>
                </li>
              ))}
            </ul>
          )}
          {client && !row && !combined && (
            <p className="text-[13px] text-ink-faint">
              {lastTreatment
                ? `Sem ciclo de manutenção ativo. Último atendimento: ${lastTreatment.service_name} em ${formatDate(lastTreatment.performed_on)}.`
                : 'Sem atendimentos registados — será usada uma mensagem genérica, sem datas.'}
            </p>
          )}

          {client && (
            <>
              <Textarea
                label={
                  <span className="flex items-center justify-between">
                    <span>Mensagem</span>
                    {edited && (
                      <button type="button" className="inline-flex items-center gap-1 text-rose-700" onClick={() => setEdited(false)}>
                        <RefreshCw className="size-3.5" /> Regenerar
                      </button>
                    )}
                  </span>
                }
                rows={6}
                value={text}
                onChange={(e) => { setText(e.target.value); setEdited(true) }}
                aria-label="Mensagem"
              />
              <Switch
                checked={mentionAvailability}
                onChange={(v) => { setMentionAvailability(v); setEdited(false) }}
                label="Mencionar horários disponíveis esta semana"
                description="Ative apenas se tiver mesmo horários livres — a mensagem nunca inventa informação."
              />
              {!client.phone && (
                <Warning>Esta cliente não tem telefone registado. <Link className="underline" to={`/clientes/${client.id}`} onClick={onClose}>Atualizar ficha</Link></Warning>
              )}
              {client.phone && !client.marketing_consent && (
                <Warning>
                  A cliente não autorizou comunicações comerciais. Para enviar lembretes, registe primeiro o consentimento na{' '}
                  <Link className="underline" to={`/clientes/${client.id}`} onClick={onClose}>ficha da cliente</Link>.
                </Warning>
              )}
              {canSend && <p className="text-[13px] text-ink-faint">Será aberto o WhatsApp para {formatPhone(client.phone)} com o texto preenchido. Nada é enviado automaticamente.</p>}
            </>
          )}
        </div>
      )}
    </Modal>
  )
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning" role="alert">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  )
}
