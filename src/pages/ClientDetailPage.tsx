import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Archive, ArchiveRestore, ArrowLeft, CalendarPlus, Download, FlaskConical, AtSign, MessageCircle,
  MessageCircleHeart, Pencil, Phone, Plus, Scissors, ShieldCheck, Trash2, UserX,
} from 'lucide-react'
import {
  useAnonymizeClient, useAppointments, useArchiveClient, useClients, useConsents, useContacts, useDeleteClient,
  usePayments, usePhotos, useReminders, useSignedUrls, useTreatmentProducts, useTreatments,
} from '@/data/hooks'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { MAINTENANCE_STATUS, intervalSourceLabel, type MaintenanceRow } from '@/domain/maintenance'
import { APPOINTMENT_STATUS, CONTACT_CHANNEL, CONTACT_REASON, CONTACT_STATUS, PAYMENT_METHOD, type AppointmentStatus, type ContactStatus } from '@/domain/constants'
import { ageOn, formatDate, formatDateTime, relativeDays } from '@/lib/dates'
import { formatEuro, formatNumber, round2, UNIT_LABEL } from '@/lib/format'
import { formatPhone, telLink, whatsappLink } from '@/lib/phone'
import { exportClientData } from '@/lib/export'
import { friendlyError } from '@/lib/supabase'
import { Avatar, Badge, Card, CardHeader, EmptyState, KeyValue, PageLoader, Segmented } from '@/components/ui/misc'
import { Button, ButtonLink, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ClientGallery } from '@/components/PhotoGallery'
import { ReminderFormModal } from '@/components/forms/ReminderForm'
import { useQuickActions } from '@/components/quickActionsContext'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import type { Appointment, Client, ClientPhoto, ContactRecord, MaintenanceReminder, Payment, Treatment, TreatmentProduct } from '@/lib/types'

type Tab = 'resumo' | 'historico' | 'fotografias' | 'contactos' | 'privacidade'

export default function ClientDetailPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'resumo'
  const setTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p }, { replace: true })
  const navigate = useNavigate()
  const qa = useQuickActions()

  const { data: clients = [], isLoading } = useClients()
  const { data: treatments = [] } = useTreatments()
  const { data: tProducts = [] } = useTreatmentProducts()
  const { data: payments = [] } = usePayments()
  const { data: appointments = [] } = useAppointments()
  const { data: contacts = [] } = useContacts()
  const { data: photos = [] } = usePhotos()
  const { data: reminders = [] } = useReminders()
  const { rows, today } = useMaintenanceRows()

  const client = clients.find((c) => c.id === id)

  const data = useMemo(() => {
    const tr = treatments.filter((t) => t.client_id === id)
    const done = tr.filter((t) => t.status === 'completed')
    const pays = payments.filter((p) => p.client_id === id)
    const now = new Date().toISOString()
    return {
      treatments: tr,
      done,
      payments: pays,
      totalPaid: round2(pays.reduce((s, p) => s + Number(p.amount), 0)),
      totalCost: round2(done.reduce((s, t) => s + Number(t.products_cost), 0)),
      appointments: appointments.filter((a) => a.client_id === id),
      upcoming: appointments.filter((a) => a.client_id === id && a.starts_at >= now && (a.status === 'scheduled' || a.status === 'confirmed')),
      contacts: contacts.filter((c) => c.client_id === id),
      photos: photos.filter((p) => p.client_id === id),
      cycles: rows.filter((r) => r.clientId === id),
      productsByTreatment: tProducts.reduce<Record<string, typeof tProducts>>((acc, p) => {
        ;(acc[p.treatment_id] ??= []).push(p)
        return acc
      }, {}),
    }
  }, [id, treatments, payments, appointments, contacts, photos, rows, tProducts])

  if (isLoading) return <PageLoader />
  if (!client)
    return <EmptyState title="Cliente não encontrada" description="Pode ter sido eliminada." action={<ButtonLink to="/clientes">Voltar às clientes</ButtonLink>} />

  const avatarPhoto = data.photos[0]?.storage_path
  const anonymized = !!client.anonymized_at

  return (
    <div>
      <Link to="/clientes" className="mb-4 hidden lg:inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="size-4" /> Clientes</Link>

      {/* Cabeçalho */}
      <Card className="mb-5 animate-fade-in p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <ClientAvatar name={client.full_name} path={avatarPhoto} />
            <div className="min-w-0">
              <h1 className="truncate text-3xl font-semibold sm:text-4xl">{client.full_name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
                {client.phone && <span>{formatPhone(client.phone)}</span>}
                {client.instagram && <span className="inline-flex items-center gap-1"><AtSign className="size-3.5" />@{client.instagram}</span>}
                {client.archived_at && <Badge tone="muted">{anonymized ? 'Anonimizada' : 'Arquivada'}</Badge>}
                {!client.marketing_consent && !anonymized && <Badge tone="warning">Sem consentimento comercial</Badge>}
              </div>
            </div>
          </div>
          {!anonymized && (
            <div className="flex flex-wrap gap-2">
              {client.phone && (
                <>
                  <IconButton label="Ligar" variant="secondary" onClick={() => (window.location.href = telLink(client.phone!))}><Phone className="size-4" /></IconButton>
                  <IconButton label="WhatsApp" variant="secondary" onClick={() => window.open(whatsappLink(client.phone!), '_blank', 'noopener')}><MessageCircle className="size-4" /></IconButton>
                </>
              )}
              <IconButton label="Editar ficha" variant="secondary" onClick={() => qa.openClient({ client })}><Pencil className="size-4" /></IconButton>
              <Button size="md" variant="soft" icon={<MessageCircleHeart className="size-4" />} onClick={() => qa.openMessage({ clientId: client.id })}>Mensagem</Button>
              <Button size="md" variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => qa.openAppointment({ defaults: { clientId: client.id } })}>Marcar</Button>
              <Button size="md" icon={<Scissors className="size-4" />} onClick={() => navigate(`/atendimentos/novo?cliente=${client.id}`)}>Atendimento</Button>
            </div>
          )}
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line/60 pt-5 sm:grid-cols-4">
          <KeyValue label="Atendimentos">{data.done.length}</KeyValue>
          <KeyValue label="Valores pagos">{formatEuro(data.totalPaid)}</KeyValue>
          <KeyValue label="Custos estimados">{formatEuro(data.totalCost)}</KeyValue>
          <KeyValue label="Último atendimento">{data.done[0] ? `${formatDate(data.done[0].performed_on)}` : '—'}</KeyValue>
        </dl>
      </Card>

      <Segmented
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'resumo', label: 'Resumo' },
          { value: 'historico', label: 'Histórico', count: data.treatments.length },
          { value: 'fotografias', label: 'Fotografias', count: data.photos.length },
          { value: 'contactos', label: 'Contactos', count: data.contacts.length },
          { value: 'privacidade', label: 'Privacidade' },
        ]}
      />

      <div className="animate-fade-in" key={tab}>
        {tab === 'resumo' && <SummaryTab client={client} data={data} today={today} reminders={reminders} />}
        {tab === 'historico' && <HistoryTab data={data} clientId={client.id} />}
        {tab === 'fotografias' && (
          <Card className="p-5">
            <ClientGallery clientId={client.id} hasConsent={client.photo_consent && !anonymized} onEnableConsent={() => qa.openClient({ client })} />
          </Card>
        )}
        {tab === 'contactos' && <ContactsTab clientId={client.id} contacts={data.contacts} treatments={data.done} />}
        {tab === 'privacidade' && <PrivacyTab client={client} />}
      </div>
    </div>
  )
}

function ClientAvatar({ name, path }: { name: string; path?: string }) {
  const { data: urls } = useSignedUrls(path ? [path] : [])
  return <Avatar name={name} src={path ? urls?.[path] : null} size="xl" />
}

interface Data {
  treatments: Treatment[]
  done: Treatment[]
  payments: Payment[]
  totalPaid: number
  totalCost: number
  appointments: Appointment[]
  upcoming: Appointment[]
  contacts: ContactRecord[]
  photos: ClientPhoto[]
  cycles: MaintenanceRow[]
  productsByTreatment: Record<string, TreatmentProduct[]>
}

function SummaryTab({ client, data, today, reminders }: { client: Client; data: Data; today: string; reminders: MaintenanceReminder[] }) {
  const qa = useQuickActions()
  const [editing, setEditing] = useState<MaintenanceRow | null>(null)
  const lastFormula = data.done.find((t) => t.color_formula)

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader title="Próximas manutenções" subtitle="Ciclo independente para cada serviço realizado" />
          {data.cycles.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-ink-faint">Sem ciclos de manutenção. São criados automaticamente quando regista um atendimento concluído de um serviço com acompanhamento.</p>
          ) : (
            <ul className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
              {data.cycles.map((r) => {
                const st = MAINTENANCE_STATUS[r.result.status]
                return (
                  <li key={r.reminderId} className="rounded-2xl border border-line/70 bg-ivory p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{r.serviceName}</p>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                      Último: {formatDate(r.lastTreatmentOn)} · <strong className="text-ink">{r.result.daysSince} dias</strong><br />
                      Prevista: {formatDate(r.result.dueOn)} ({relativeDays(r.result.daysRemaining)})<br />
                      <span className="text-ink-faint">{intervalSourceLabel(r.result.source)} · {r.result.intervalDays} dias{r.result.requiresEvaluation ? ' · requer avaliação' : ''}</span>
                    </p>
                    {r.snoozedUntil && r.snoozedUntil > today && <p className="mt-1 text-xs text-info">Lembrete adiado até {formatDate(r.snoozedUntil)}</p>}
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>Ajustar previsão</Button>
                      {r.result.status !== 'em_dia' && <Button size="sm" variant="soft" onClick={() => qa.openMessage({ clientId: r.clientId, serviceId: r.serviceId })}>Mensagem</Button>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Observações" />
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <KeyValue label="Observações gerais"><span className="whitespace-pre-wrap">{client.notes || '—'}</span></KeyValue>
            <KeyValue label="Observações técnicas"><span className="whitespace-pre-wrap">{client.technical_notes || '—'}</span></KeyValue>
            {lastFormula && (
              <div className="rounded-2xl bg-gold-soft p-4 sm:col-span-2">
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#8a6b45]"><FlaskConical className="size-3.5" /> Última fórmula de coloração · {formatDate(lastFormula.performed_on)}</p>
                <p className="mt-1 font-mono text-sm whitespace-pre-wrap">{lastFormula.color_formula}</p>
              </div>
            )}
          </div>
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader title="Dados pessoais" action={<IconButton label="Editar" onClick={() => qa.openClient({ client })}><Pencil className="size-4" /></IconButton>} />
          <dl className="grid gap-4 px-5 pb-5">
            <KeyValue label="Telefone">{formatPhone(client.phone)}</KeyValue>
            <KeyValue label="Instagram">{client.instagram ? `@${client.instagram}` : '—'}</KeyValue>
            <KeyValue label="Data de nascimento">{client.birth_date ? `${formatDate(client.birth_date)} (${ageOn(client.birth_date, today)} anos)` : '—'}</KeyValue>
            <KeyValue label="Cliente desde">{formatDate(client.registered_on)}</KeyValue>
            <KeyValue label="Consentimentos">
              <span className="flex flex-wrap gap-1.5">
                <Badge tone={client.photo_consent ? 'success' : 'muted'}>{client.photo_consent ? 'Fotografias ✓' : 'Fotografias ✗'}</Badge>
                <Badge tone={client.marketing_consent ? 'success' : 'muted'}>{client.marketing_consent ? 'Comunicações ✓' : 'Comunicações ✗'}</Badge>
              </span>
            </KeyValue>
          </dl>
        </Card>
        <Card>
          <CardHeader title="Próximas marcações" action={<IconButton label="Nova marcação" onClick={() => qa.openAppointment({ defaults: { clientId: client.id } })}><Plus className="size-4" /></IconButton>} />
          {data.upcoming.length === 0 ? <p className="px-5 pb-5 text-sm text-ink-faint">Sem marcações futuras.</p> : (
            <ul className="space-y-2 px-5 pb-5">
              {data.upcoming.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 rounded-2xl bg-sand/60 px-4 py-3 text-sm">
                  <span><strong>{formatDateTime(a.starts_at)}</strong><br /><span className="text-ink-faint">{a.service_name}</span></span>
                  <Badge tone={APPOINTMENT_STATUS[a.status as AppointmentStatus].tone}>{APPOINTMENT_STATUS[a.status as AppointmentStatus].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ReminderFormModal open={!!editing} onClose={() => setEditing(null)} row={editing} reminder={reminders.find((r) => r.id === editing?.reminderId) ?? null} />
    </div>
  )
}

function HistoryTab({ data, clientId }: { data: Data; clientId: string }) {
  const navigate = useNavigate()
  const { data: urls = {} } = useSignedUrls(data.photos.filter((p) => p.treatment_id).map((p) => p.storage_path))
  const paymentsByTreatment = new Map(data.payments.filter((p) => p.treatment_id).map((p) => [p.treatment_id!, p]))

  // Linha cronológica: atendimentos + marcações canceladas/faltas
  const items = [
    ...data.treatments.map((t) => ({ kind: 'treatment' as const, date: t.performed_on, t })),
    ...data.appointments
      .filter((a) => a.status === 'cancelled' || a.status === 'no_show')
      .map((a) => ({ kind: 'appointment' as const, date: a.starts_at.slice(0, 10), a })),
  ].sort((x, y) => y.date.localeCompare(x.date))

  if (items.length === 0)
    return (
      <Card>
        <EmptyState icon={<Scissors className="size-6" />} title="Sem atendimentos" description="Registe o primeiro atendimento — pode usar uma data passada para importar o histórico." action={<Button onClick={() => navigate(`/atendimentos/novo?cliente=${clientId}`)}>Novo atendimento</Button>} />
      </Card>
    )

  return (
    <ol className="relative space-y-4 border-l border-line pl-6 sm:ml-3">
      {items.map((it) =>
        it.kind === 'appointment' ? (
          <li key={it.a.id} className="relative">
            <span className="absolute top-2 -left-[29px] size-2.5 rounded-full bg-line ring-4 ring-ivory" />
            <p className="text-sm text-ink-faint">
              {formatDate(it.date)} · {it.a.service_name} — <Badge tone={APPOINTMENT_STATUS[it.a.status as AppointmentStatus].tone}>{APPOINTMENT_STATUS[it.a.status as AppointmentStatus].label}</Badge>
            </p>
          </li>
        ) : (
          <li key={it.t.id} className="relative">
            <span className={cn('absolute top-5 -left-[30px] size-3 rounded-full ring-4 ring-ivory', it.t.status === 'completed' ? 'bg-rose-500' : 'bg-line')} />
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium tracking-wide text-ink-faint uppercase">{formatDate(it.t.performed_on)}</p>
                  <p className="mt-0.5 font-display text-2xl font-semibold">{it.t.service_name}</p>
                </div>
                <div className="flex items-center gap-2">
                  {it.t.status !== 'completed' && <Badge tone="muted">{it.t.status === 'cancelled' ? 'Cancelado' : 'Falta'}</Badge>}
                  <IconButton label="Editar atendimento" onClick={() => navigate(`/atendimentos/${it.t.id}/editar`)}><Pencil className="size-4" /></IconButton>
                </div>
              </div>
              {it.t.description && <p className="mt-2 text-sm whitespace-pre-wrap text-ink-soft">{it.t.description}</p>}
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <KeyValue label="Valor cobrado">{formatEuro(it.t.final_price)}</KeyValue>
                <KeyValue label="Desconto">{Number(it.t.discount) > 0 ? formatEuro(it.t.discount) : '—'}</KeyValue>
                <KeyValue label="Custo estimado">{formatEuro(it.t.products_cost)}</KeyValue>
                <KeyValue label="Pagamento">{paymentsByTreatment.get(it.t.id) ? PAYMENT_METHOD[paymentsByTreatment.get(it.t.id)!.method as keyof typeof PAYMENT_METHOD] : 'Não registado'}</KeyValue>
              </dl>
              {(data.productsByTreatment[it.t.id] ?? []).length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-medium text-ink-faint">Produtos utilizados</p>
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {data.productsByTreatment[it.t.id].map((p) => (
                      <li key={p.id} className="rounded-full bg-sand px-3 py-1 text-xs">
                        {p.product_name} · {formatNumber(p.quantity)} {UNIT_LABEL[p.unit]} · {formatEuro(p.total_cost)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {it.t.color_formula && (
                <div className="mt-4 rounded-2xl bg-gold-soft px-4 py-3">
                  <p className="text-xs font-medium text-[#8a6b45]">Fórmula de coloração</p>
                  <p className="mt-0.5 font-mono text-sm whitespace-pre-wrap">{it.t.color_formula}</p>
                </div>
              )}
              {it.t.technical_notes && <p className="mt-3 text-sm whitespace-pre-wrap text-ink-soft"><span className="font-medium text-ink">Observações técnicas: </span>{it.t.technical_notes}</p>}
              {it.t.next_maintenance_on && <p className="mt-3 text-sm text-ink-soft">Próxima manutenção recomendada: <strong className="text-ink">{formatDate(it.t.next_maintenance_on)}</strong></p>}
              {data.photos.some((p) => p.treatment_id === it.t.id) && (
                <div className="mt-4 flex gap-2 overflow-x-auto">
                  {data.photos.filter((p) => p.treatment_id === it.t.id).map((p) => (
                    <div key={p.id} className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-sand">
                      {urls[p.storage_path] && <img src={urls[p.storage_path]} alt="" className="size-full object-cover" />}
                      <span className="absolute bottom-1 left-1 rounded-full bg-ink/70 px-1.5 text-[10px] text-white uppercase">{p.kind}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </li>
        ),
      )}
    </ol>
  )
}

function ContactsTab({ clientId, contacts, treatments }: { clientId: string; contacts: Data['contacts']; treatments: Data['done'] }) {
  const qa = useQuickActions()
  return (
    <Card>
      <CardHeader
        title="Histórico de contactos"
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => qa.openContact({ clientId })}>Registar</Button>
            <Button size="sm" variant="soft" onClick={() => qa.openMessage({ clientId })}>Gerar mensagem</Button>
          </div>
        }
      />
      {contacts.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-ink-faint">Ainda não há contactos registados.</p>
      ) : (
        <ul className="divide-y divide-line/60">
          {contacts.map((c) => {
            const recovered = c.contacted_at && treatments.some((t) => t.performed_on >= c.contacted_at!.slice(0, 10))
            return (
              <li key={c.id}>
                <button onClick={() => qa.openContact({ contact: c })} className="w-full px-5 py-4 text-left hover:bg-sand/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={CONTACT_STATUS[c.status as ContactStatus].tone}>{CONTACT_STATUS[c.status as ContactStatus].label}</Badge>
                    {recovered && <Badge tone="success">Regressou</Badge>}
                    <span className="text-[13px] text-ink-faint">
                      {c.contacted_at ? formatDateTime(c.contacted_at) : 'Pendente'} · {CONTACT_CHANNEL[c.channel as keyof typeof CONTACT_CHANNEL]} · {CONTACT_REASON[c.reason as keyof typeof CONTACT_REASON]}
                    </span>
                  </div>
                  {c.message && <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{c.message}</p>}
                  {c.response && <p className="mt-1 text-sm"><span className="text-ink-faint">Resposta: </span>{c.response}</p>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function PrivacyTab({ client }: { client: Client }) {
  const { data: consents = [] } = useConsents(client.id)
  const archive = useArchiveClient()
  const anonymize = useAnonymizeClient()
  const del = useDeleteClient()
  const toast = useToast()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState<'anon' | 'delete' | null>(null)
  const [exporting, setExporting] = useState(false)

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader title={<span className="flex items-center gap-2"><ShieldCheck className="size-4 text-success" /> Histórico de consentimentos</span>} subtitle="Registo automático de cada alteração" />
        {consents.length === 0 ? <p className="px-5 pb-5 text-sm text-ink-faint">Sem registos.</p> : (
          <ul className="space-y-2 px-5 pb-5">
            {consents.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-2xl bg-sand/60 px-4 py-2.5 text-sm">
                <span>{c.consent_type === 'photos' ? 'Fotografias' : 'Comunicações comerciais'}<br /><span className="text-xs text-ink-faint">{formatDateTime(c.recorded_at)} · {c.source === 'registo' ? 'registo inicial' : 'atualização'}</span></span>
                <Badge tone={c.granted ? 'success' : 'muted'}>{c.granted ? 'Autorizado' : 'Não autorizado'}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Direitos da titular (RGPD)" subtitle="Acesso, portabilidade, apagamento" />
        <div className="grid gap-3 px-5 pb-5">
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            loading={exporting}
            onClick={async () => {
              setExporting(true)
              try { await exportClientData(client.id); toast.success('Dados exportados.') } catch (e) { toast.error(friendlyError(e)) }
              setExporting(false)
            }}
          >
            Exportar dados da cliente (JSON)
          </Button>
          {!client.anonymized_at && (
            <Button variant="secondary" icon={client.archived_at ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} loading={archive.isPending} onClick={() => archive.mutate({ id: client.id, archived: !client.archived_at })}>
              {client.archived_at ? 'Reativar cliente' : 'Arquivar cliente'}
            </Button>
          )}
          {!client.anonymized_at && (
            <Button variant="secondary" className="text-danger" icon={<UserX className="size-4" />} onClick={() => setConfirm('anon')}>Anonimizar dados pessoais</Button>
          )}
          <Button variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirm('delete')}>Eliminar definitivamente</Button>
          <p className="text-xs leading-relaxed text-ink-faint">
            A anonimização remove nome, contactos, notas, fotografias e mensagens, mantendo os valores faturados para fins contabilísticos. A eliminação apaga tudo, exceto pagamentos (que ficam sem ligação à cliente).
          </p>
        </div>
      </Card>
      <ConfirmDialog
        open={confirm === 'anon'}
        onClose={() => setConfirm(null)}
        title="Anonimizar cliente?"
        description="Esta ação é irreversível. Os dados pessoais, fotografias e histórico de mensagens serão removidos."
        confirmLabel="Anonimizar"
        danger
        loading={anonymize.isPending}
        onConfirm={async () => { await anonymize.mutateAsync({ id: client.id }).catch(() => null); setConfirm(null) }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        title="Eliminar cliente?"
        description={`Todos os dados de ${client.full_name} (atendimentos, fotografias, contactos e marcações) serão apagados de forma irreversível.`}
        confirmLabel="Eliminar definitivamente"
        danger
        loading={del.isPending}
        onConfirm={async () => {
          const ok = await del.mutateAsync({ id: client.id }).catch(() => null)
          setConfirm(null)
          if (ok !== null) navigate('/clientes', { replace: true })
        }}
      />
    </div>
  )
}
