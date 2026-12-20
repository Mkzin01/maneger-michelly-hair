import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, CalendarPlus, History, MessageCircleHeart, Receipt, Scissors, UserPlus } from 'lucide-react'
import { QuickActionsContext, type QuickActionsApi } from './quickActionsContext'
import { ClientFormModal } from './forms/ClientForm'
import { AppointmentFormModal, type AppointmentDefaults } from './forms/AppointmentForm'
import { ExpenseFormModal } from './forms/ExpenseForm'
import { MessageComposerModal } from './forms/MessageComposer'
import { ContactFormModal } from './forms/ContactForm'
import { GlobalSearch } from './GlobalSearch'
import { Modal } from './ui/Modal'
import type { Appointment, Client, ContactRecord, Expense } from '@/lib/types'

type ClientState = { client?: Client | null; initialName?: string; onSaved?: (c: Client) => void }

export function QuickActionsProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [client, setClient] = useState<ClientState | null>(null)
  const [appointment, setAppointment] = useState<{ appointment?: Appointment | null; defaults?: AppointmentDefaults } | null>(null)
  const [expense, setExpense] = useState<{ expense?: Expense | null } | null>(null)
  const [message, setMessage] = useState<{ clientId?: string | null; serviceId?: string | null } | null>(null)
  const [contact, setContact] = useState<{ contact?: ContactRecord | null; clientId?: string | null } | null>(null)
  const [menu, setMenu] = useState(false)
  const [search, setSearch] = useState(false)

  const api = useMemo<QuickActionsApi>(
    () => ({
      openClient: (o = {}) => setClient(o),
      openAppointment: (o = {}) => setAppointment(o),
      openExpense: (o = {}) => setExpense(o),
      openMessage: (o = {}) => setMessage(o),
      openContact: (o = {}) => setContact(o),
      openMenu: () => setMenu(true),
      openSearch: () => setSearch(true),
    }),
    [],
  )

  const closeClient = useCallback(() => setClient(null), [])
  const closeAppointment = useCallback(() => setAppointment(null), [])
  const closeExpense = useCallback(() => setExpense(null), [])
  const closeMessage = useCallback(() => setMessage(null), [])
  const closeContact = useCallback(() => setContact(null), [])
  const closeMenu = useCallback(() => setMenu(false), [])
  const closeSearch = useCallback(() => setSearch(false), [])

  const actions = [
    { icon: UserPlus, label: 'Adicionar cliente', run: () => api.openClient({ onSaved: (c) => navigate(`/clientes/${c.id}`) }) },
    { icon: Scissors, label: 'Novo atendimento', run: () => navigate('/atendimentos/novo') },
    { icon: History, label: 'Atendimentos já feitos', run: () => navigate('/atendimentos/ja-feitos') },
    { icon: CalendarPlus, label: 'Nova marcação', run: () => api.openAppointment() },
    { icon: Receipt, label: 'Registar despesa', run: () => api.openExpense() },
    { icon: BellRing, label: 'Clientes para contactar', run: () => navigate('/manutencao') },
    { icon: MessageCircleHeart, label: 'Gerar mensagem', run: () => api.openMessage() },
  ]

  return (
    <QuickActionsContext.Provider value={api}>
      {children}
      <ClientFormModal open={!!client} onClose={closeClient} client={client?.client} initialName={client?.initialName} onSaved={client?.onSaved} />
      <AppointmentFormModal open={!!appointment} onClose={closeAppointment} appointment={appointment?.appointment} defaults={appointment?.defaults} />
      <ExpenseFormModal open={!!expense} onClose={closeExpense} expense={expense?.expense} />
      <MessageComposerModal open={!!message} onClose={closeMessage} clientId={message?.clientId} serviceId={message?.serviceId} />
      <ContactFormModal open={!!contact} onClose={closeContact} contact={contact?.contact} clientId={contact?.clientId} />
      <GlobalSearch open={search} onClose={closeSearch} />
      <Modal open={menu} onClose={closeMenu} title="Atalhos" size="sm">
        <div className="grid grid-cols-2 gap-2.5 pb-2">
          {actions.map(({ icon: Icon, label, run }) => (
            <button
              key={label}
              type="button"
              onClick={() => { setMenu(false); run() }}
              className="flex flex-col items-start gap-3 rounded-2xl border border-line/70 bg-white p-4 text-left text-[15px] font-medium shadow-soft transition-all hover:-translate-y-0.5 active:scale-[0.98]"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-700"><Icon className="size-5" /></span>
              {label}
            </button>
          ))}
        </div>
      </Modal>
    </QuickActionsContext.Provider>
  )
}
