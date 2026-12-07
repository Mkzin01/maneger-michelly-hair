import { createContext, useContext } from 'react'
import type { Appointment, Client, ContactRecord, Expense } from '@/lib/types'
import type { AppointmentDefaults } from './forms/AppointmentForm'

export interface QuickActionsApi {
  openClient: (opts?: { client?: Client | null; initialName?: string; onSaved?: (c: Client) => void }) => void
  openAppointment: (opts?: { appointment?: Appointment | null; defaults?: AppointmentDefaults }) => void
  openExpense: (opts?: { expense?: Expense | null }) => void
  openMessage: (opts?: { clientId?: string | null; serviceId?: string | null }) => void
  openContact: (opts?: { contact?: ContactRecord | null; clientId?: string | null }) => void
  openMenu: () => void
  openSearch: () => void
}

export const QuickActionsContext = createContext<QuickActionsApi | null>(null)

export function useQuickActions(): QuickActionsApi {
  const ctx = useContext(QuickActionsContext)
  if (!ctx) throw new Error('QuickActionsProvider em falta')
  return ctx
}
