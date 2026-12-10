import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { ChipGroup, Input, Select, Textarea } from '@/components/ui/Form'
import { ClientPicker } from '@/components/ClientPicker'
import { useAppointments, useClients, useSaveAppointment, useServices } from '@/data/hooks'
import { AppointmentMessageModal } from '@/components/agenda/AppointmentMessageModal'
import { findConflict } from '@/domain/agenda'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '@/domain/constants'
import { lisbonToDate, toLisbonDate, toLisbonTime, todayISO } from '@/lib/dates'
import { parseDecimal } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { useQuickActions } from '@/components/quickActionsContext'

export interface AppointmentDefaults {
  clientId?: string | null
  date?: string
  time?: string
  serviceId?: string | null
}

export function AppointmentFormModal({
  open,
  onClose,
  appointment,
  defaults,
}: {
  open: boolean
  onClose: () => void
  appointment?: Appointment | null
  defaults?: AppointmentDefaults
}) {
  const { data: services = [] } = useServices()
  const { data: appointments = [] } = useAppointments()
  const save = useSaveAppointment()
  const qa = useQuickActions()
  const { data: clients = [] } = useClients()
  /** Marcação acabada de criar: propõe enviar a confirmação à cliente. */
  const [created, setCreated] = useState<Appointment | null>(null)
  const createdClient = created ? clients.find((c) => c.id === created.client_id) : null

  const [clientId, setClientId] = useState<string | null>(null)
  const [serviceId, setServiceId] = useState<string>('')
  const [date, setDate] = useState(todayISO())
  const [time, setTime] = useState('10:00')
  const [duration, setDuration] = useState('60')
  const [price, setPrice] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<AppointmentStatus>('scheduled')
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setErrors({})
    if (appointment) {
      const start = new Date(appointment.starts_at)
      setClientId(appointment.client_id)
      setServiceId(appointment.service_id ?? '')
      setDate(toLisbonDate(start))
      setTime(toLisbonTime(start))
      setDuration(String(appointment.duration_minutes))
      setPrice(appointment.expected_price != null ? String(appointment.expected_price).replace('.', ',') : '')
      setNotes(appointment.notes ?? '')
      setStatus(appointment.status as AppointmentStatus)
    } else {
      setClientId(defaults?.clientId ?? null)
      setServiceId(defaults?.serviceId ?? '')
      setDate(defaults?.date ?? todayISO())
      setTime(defaults?.time ?? '10:00')
      const svc = services.find((s) => s.id === defaults?.serviceId)
      setDuration(String(svc?.default_duration_minutes ?? 60))
      setPrice(svc ? String(svc.default_price).replace('.', ',') : '')
      setNotes('')
      setStatus('scheduled')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointment])

  const onService = (id: string) => {
    setServiceId(id)
    const svc = services.find((s) => s.id === id)
    if (svc) {
      setDuration(String(svc.default_duration_minutes))
      setPrice(String(svc.default_price).replace('.', ','))
    }
  }

  const range = useMemo(() => {
    if (!date || !/^\d{2}:\d{2}$/.test(time)) return null
    const start = lisbonToDate(date, time)
    const mins = Number(duration) || 0
    return { start, end: new Date(start.getTime() + mins * 60000) }
  }, [date, time, duration])

  const conflict = useMemo(() => {
    if (!range || (status !== 'scheduled' && status !== 'confirmed')) return null
    return findConflict(appointments, { id: appointment?.id, ...range })
  }, [appointments, range, appointment, status])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    const svc = services.find((s) => s.id === serviceId)
    const mins = Number(duration)
    const expected = price.trim() ? parseDecimal(price) : null
    if (!clientId) errs.client = 'Selecione a cliente.'
    if (!svc) errs.service = 'Selecione o serviço.'
    if (!range) errs.time = 'Indique a data e a hora.'
    if (!Number.isInteger(mins) || mins < 5 || mins > 720) errs.duration = 'Duração entre 5 e 720 minutos.'
    if (price.trim() && (expected === null || expected < 0)) errs.price = 'Valor inválido.'
    if (conflict) errs.time = 'Este horário sobrepõe-se a outra marcação.'
    setErrors(errs)
    if (Object.keys(errs).length || !range || !svc) return

    const ok = await save
      .mutateAsync({
        id: appointment?.id,
        values: {
          client_id: clientId!,
          service_id: svc.id,
          service_name: svc.name,
          starts_at: range.start.toISOString(),
          ends_at: range.end.toISOString(),
          duration_minutes: mins,
          expected_price: expected,
          notes: notes.trim() || null,
          status,
        },
      })
      .catch(() => null)
    if (!ok) return
    const c = clients.find((x) => x.id === ok.client_id)
    if (!appointment && c?.phone && new Date(ok.starts_at).getTime() > Date.now()) setCreated(ok)
    else onClose()
  }

  const closeCreated = () => {
    setCreated(null)
    onClose()
  }

  const conflictClient = conflict ? `${toLisbonTime(new Date(conflict.starts_at))}–${toLisbonTime(new Date(conflict.ends_at))} (${conflict.service_name})` : ''

  return (
    <>
    <AppointmentMessageModal
      open={open && !!created}
      onClose={closeCreated}
      appointment={created}
      client={createdClient}
      kind="confirmacao_marcacao"
      heading={{ title: 'Marcação criada', description: 'Enviar a confirmação à cliente por WhatsApp?' }}
    />
    <Modal
      open={open && !created}
      onClose={onClose}
      title={appointment ? 'Editar marcação' : 'Nova marcação'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="appointment-form" loading={save.isPending} disabled={!!conflict}>
            {appointment ? 'Guardar alterações' : 'Marcar'}
          </Button>
        </>
      }
    >
      <form id="appointment-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <ClientPicker value={clientId} onChange={setClientId} error={errors.client} onCreateNew={(name) => qa.openClient({ initialName: name, onSaved: (c) => setClientId(c.id) })} />
        </div>
        <Select label="Serviço" required value={serviceId} onChange={(e) => onService(e.target.value)} error={errors.service} fieldClassName="sm:col-span-2">
          <option value="">Selecionar serviço…</option>
          {services.filter((s) => s.active || s.id === serviceId).map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </Select>
        <Input label="Data" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="Hora" type="time" required step={300} value={time} onChange={(e) => setTime(e.target.value)} error={errors.time} />
        <Input label="Duração" inputMode="numeric" suffix="min" value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, ''))} error={errors.duration} />
        <Input label="Valor previsto" inputMode="decimal" suffix="€" value={price} onChange={(e) => setPrice(e.target.value)} error={errors.price} placeholder="0,00" />
        {conflict && (
          <div className="flex items-start gap-2 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger sm:col-span-2" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            Conflito de horário com a marcação das {conflictClient}.
          </div>
        )}
        {appointment && (
          <ChipGroup
            className="sm:col-span-2"
            label="Estado"
            value={status}
            onChange={setStatus}
            options={(Object.keys(APPOINTMENT_STATUS) as AppointmentStatus[]).filter((s) => s !== 'completed' || status === 'completed').map((s) => ({ value: s, label: APPOINTMENT_STATUS[s].label }))}
          />
        )}
        <Textarea label="Notas" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} fieldClassName="sm:col-span-2" />
      </form>
    </Modal>
    </>
  )
}
