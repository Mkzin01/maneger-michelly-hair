import { useEffect, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input, Switch, Textarea } from '@/components/ui/Form'
import { useUpdateReminder } from '@/data/hooks'
import type { MaintenanceRow } from '@/domain/maintenance'
import { intervalSourceLabel } from '@/domain/maintenance'
import { addDays, formatDate, todayISO } from '@/lib/dates'
import type { MaintenanceReminder } from '@/lib/types'

/** Previsão individual por cliente e por serviço. */
export function ReminderFormModal({
  open,
  onClose,
  reminder,
  row,
}: {
  open: boolean
  onClose: () => void
  reminder: MaintenanceReminder | null
  row?: MaintenanceRow | null
}) {
  const update = useUpdateReminder()
  const [interval, setInterval] = useState('')
  const [snooze, setSnooze] = useState('')
  const [dismissed, setDismissed] = useState(false)
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!open || !reminder) return
    setInterval(reminder.custom_interval_days ? String(reminder.custom_interval_days) : '')
    setSnooze(reminder.snoozed_until ?? '')
    setDismissed(reminder.dismissed)
    setNotes(reminder.notes ?? '')
  }, [open, reminder])

  if (!reminder) return null
  const days = Number(interval)
  const invalid = interval !== '' && (!Number.isInteger(days) || days < 1 || days > 730)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (invalid) return
    const ok = await update
      .mutateAsync({
        id: reminder.id,
        values: { custom_interval_days: interval ? days : null, snoozed_until: snooze || null, dismissed, notes: notes.trim() || null },
      })
      .catch(() => null)
    if (ok) onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Previsão de manutenção"
      description={row ? `${row.clientName} · ${row.serviceName}` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="reminder-form" loading={update.isPending}>Guardar</Button>
        </>
      }
    >
      <form id="reminder-form" onSubmit={submit} className="grid gap-4">
        {row && (
          <p className="rounded-2xl bg-sand px-4 py-3 text-[13px] leading-relaxed text-ink-soft">
            Último atendimento: <strong>{formatDate(row.lastTreatmentOn)}</strong> ({row.result.daysSince} dias).<br />
            Previsão atual: <strong>{formatDate(row.result.dueOn)}</strong> — {intervalSourceLabel(row.result.source).toLowerCase()} ({row.result.intervalDays} dias).
            {row.result.requiresEvaluation && <><br />Intervalo indicativo: requer avaliação profissional.</>}
          </p>
        )}
        <Input
          label="Intervalo individual (dias)"
          inputMode="numeric"
          suffix="dias"
          placeholder="Usar o intervalo do serviço"
          value={interval}
          onChange={(e) => setInterval(e.target.value.replace(/\D/g, ''))}
          error={invalid ? 'Entre 1 e 730 dias.' : null}
          hint={row && interval && !invalid ? `Nova previsão: ${formatDate(addDays(row.lastTreatmentOn, days))}` : 'Deixe vazio para usar o intervalo definido no serviço.'}
        />
        <Input label="Adiar lembrete até" type="date" min={todayISO()} value={snooze} onChange={(e) => setSnooze(e.target.value)} hint="Ex.: a cliente pediu para ser contactada mais tarde." />
        <Switch checked={dismissed} onChange={setDismissed} label="Deixar de acompanhar este ciclo" description="A cliente deixou de fazer este serviço." />
        <Textarea label="Notas" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </form>
    </Modal>
  )
}
