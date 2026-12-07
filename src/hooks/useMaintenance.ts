import { useMemo } from 'react'
import { useAppointments, useClients, useContacts, useProfile, useReminders, useServices } from '@/data/hooks'
import { buildMaintenanceRows } from '@/domain/maintenance'
import { todayISO } from '@/lib/dates'

/** Linhas de manutenção calculadas a partir dos dados reais (recalculadas a cada dia). */
export function useMaintenanceRows() {
  const clients = useClients()
  const reminders = useReminders()
  const services = useServices()
  const appointments = useAppointments()
  const contacts = useContacts()
  const profile = useProfile()
  const today = todayISO()

  const rows = useMemo(() => {
    if (!clients.data || !reminders.data || !services.data || !appointments.data || !contacts.data) return []
    const now = new Date().toISOString()
    return buildMaintenanceRows({
      today,
      approachingWindowDays: profile.data?.approaching_window_days ?? 7,
      clients: clients.data,
      reminders: reminders.data,
      services: services.data,
      rules: services.data.filter((s) => s.rule).map((s) => ({ ...s.rule!, service_id: s.id })),
      upcomingAppointments: appointments.data.filter((a) => (a.status === 'scheduled' || a.status === 'confirmed') && a.starts_at >= now),
      contacts: contacts.data,
    })
  }, [clients.data, reminders.data, services.data, appointments.data, contacts.data, profile.data, today])

  const isLoading = clients.isLoading || reminders.isLoading || services.isLoading || appointments.isLoading || contacts.isLoading
  const error = clients.error || reminders.error || services.error || appointments.error || contacts.error
  return { rows, isLoading, error, today }
}
