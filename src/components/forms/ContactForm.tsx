import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { ChipGroup, Input, Select, Textarea } from '@/components/ui/Form'
import { ClientPicker } from '@/components/ClientPicker'
import { useAppointments, useDeleteContact, useSaveContact, useServices } from '@/data/hooks'
import { CONTACT_CHANNEL, CONTACT_REASON, CONTACT_STATUS, type ContactChannel, type ContactReason, type ContactStatus } from '@/domain/constants'
import { formatDateTime, lisbonToDate, toLisbonDate, toLisbonTime, todayISO } from '@/lib/dates'
import type { ContactRecord } from '@/lib/types'

export function ContactFormModal({
  open,
  onClose,
  contact,
  clientId: initialClientId,
}: {
  open: boolean
  onClose: () => void
  contact?: ContactRecord | null
  clientId?: string | null
}) {
  const save = useSaveContact()
  const del = useDeleteContact()
  const { data: services = [] } = useServices()
  const { data: appointments = [] } = useAppointments()

  const [clientId, setClientId] = useState<string | null>(null)
  const [serviceId, setServiceId] = useState('')
  const [reason, setReason] = useState<ContactReason>('manutencao')
  const [channel, setChannel] = useState<ContactChannel>('whatsapp')
  const [status, setStatus] = useState<ContactStatus>('contactada')
  const [message, setMessage] = useState('')
  const [response, setResponse] = useState('')
  const [appointmentId, setAppointmentId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [time, setTime] = useState('12:00')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setClientId(contact?.client_id ?? initialClientId ?? null)
    setServiceId(contact?.service_id ?? '')
    setReason((contact?.reason as ContactReason) ?? 'manutencao')
    setChannel((contact?.channel as ContactChannel) ?? 'whatsapp')
    setStatus((contact?.status as ContactStatus) ?? 'contactada')
    setMessage(contact?.message ?? '')
    setResponse(contact?.response ?? '')
    setAppointmentId(contact?.appointment_id ?? '')
    const at = contact?.contacted_at ? new Date(contact.contacted_at) : new Date()
    setDate(toLisbonDate(at))
    setTime(toLisbonTime(at))
  }, [open, contact, initialClientId])

  const clientAppointments = useMemo(
    () => appointments.filter((a) => a.client_id === clientId && a.status !== 'cancelled').slice(-10).reverse(),
    [appointments, clientId],
  )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clientId) return setError('Selecione a cliente.')
    const performed = status !== 'por_contactar'
    const ok = await save
      .mutateAsync({
        id: contact?.id,
        values: {
          client_id: clientId,
          service_id: serviceId || null,
          reason,
          channel,
          status,
          message: message.trim() || null,
          response: response.trim() || null,
          appointment_id: appointmentId || null,
          contacted_at: performed ? lisbonToDate(date, time).toISOString() : null,
        },
      })
      .catch(() => null)
    if (ok) onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={contact ? 'Atualizar contacto' : 'Registar contacto'}
      description={contact?.contacted_at ? `Contacto de ${formatDateTime(contact.contacted_at)}` : undefined}
      footer={
        <>
          {contact && (
            <Button variant="ghost" className="mr-auto text-danger" loading={del.isPending} onClick={async () => { await del.mutateAsync({ id: contact.id }).catch(() => null); onClose() }}>
              Eliminar
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="contact-form" loading={save.isPending}>Guardar</Button>
        </>
      }
    >
      <form id="contact-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <ClientPicker value={clientId} onChange={setClientId} error={error} disabled={!!contact} />
        </div>
        <ChipGroup
          className="sm:col-span-2"
          label="Estado"
          value={status}
          onChange={setStatus}
          options={(Object.keys(CONTACT_STATUS) as ContactStatus[]).map((s) => ({ value: s, label: CONTACT_STATUS[s].label }))}
        />
        <Select label="Motivo" value={reason} onChange={(e) => setReason(e.target.value as ContactReason)}>
          {Object.entries(CONTACT_REASON).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select label="Canal" value={channel} onChange={(e) => setChannel(e.target.value as ContactChannel)}>
          {Object.entries(CONTACT_CHANNEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select label="Serviço (opcional)" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
          <option value="">—</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        {status !== 'por_contactar' ? (
          <div className="grid grid-cols-2 gap-3">
            <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Input label="Hora" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        ) : <div />}
        <Textarea label="Mensagem utilizada" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} fieldClassName="sm:col-span-2" />
        <Textarea label="Resposta da cliente" value={response} onChange={(e) => setResponse(e.target.value)} rows={2} fieldClassName="sm:col-span-2" />
        {(status === 'marcou' || appointmentId) && (
          <Select label="Nova marcação" value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)} fieldClassName="sm:col-span-2" hint="Associe a marcação resultante deste contacto.">
            <option value="">—</option>
            {clientAppointments.map((a) => (
              <option key={a.id} value={a.id}>{formatDateTime(a.starts_at)} · {a.service_name}</option>
            ))}
          </Select>
        )}
      </form>
    </Modal>
  )
}
