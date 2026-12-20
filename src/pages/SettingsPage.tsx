import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Database, Download, KeyRound, LogOut, MessageSquareText, Plus, Scissors, ShieldCheck, UserRound } from 'lucide-react'
import { useClients, useProfile, useSaveProfile, useSaveService, useServices, useTreatments } from '@/data/hooks'
import { SERVICE_CATEGORIES, type ServiceCategory } from '@/domain/constants'
import { APPOINTMENT_TEMPLATE_KEYS, DEFAULT_TEMPLATES, TEMPLATE_KEYS, renderTemplate, type TemplateKey } from '@/domain/messages'
import { addDays, daysBetween, formatDate, todayISO } from '@/lib/dates'
import { formatEuro, parseDecimal } from '@/lib/format'
import { normalizePhone } from '@/lib/phone'
import { db, friendlyError } from '@/lib/supabase'
import { downloadFile, exportBackup, toCSV } from '@/lib/export'
import type { ServiceWithRule } from '@/lib/types'
import { passwordProblem } from './auth/ResetPasswordPage'
import { Badge, Card, CardHeader, PageHeader, PageLoader, Segmented } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { Input, Select, Switch, Textarea } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { clientNif } from '@/lib/nif'
import { useAuth } from '@/lib/auth'

type Section = 'perfil' | 'servicos' | 'mensagens' | 'seguranca' | 'dados'

export default function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const sec = (params.get('sec') as Section) ?? 'perfil'
  const setSec = (s: Section) => setParams((p) => { p.set('sec', s); return p }, { replace: true })
  const { isLoading } = useProfile()
  if (isLoading) return <PageLoader />

  return (
    <div>
      <PageHeader title="Definições" />
      <Segmented
        className="mb-6"
        value={sec}
        onChange={setSec}
        options={[
          { value: 'perfil', label: <span className="inline-flex items-center gap-1.5"><UserRound className="size-4" />Perfil</span> },
          { value: 'servicos', label: <span className="inline-flex items-center gap-1.5"><Scissors className="size-4" />Serviços e intervalos</span> },
          { value: 'mensagens', label: <span className="inline-flex items-center gap-1.5"><MessageSquareText className="size-4" />Mensagens</span> },
          { value: 'seguranca', label: <span className="inline-flex items-center gap-1.5"><KeyRound className="size-4" />Segurança</span> },
          { value: 'dados', label: <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4" />Dados e RGPD</span> },
        ]}
      />
      <div className="animate-fade-in" key={sec}>
        {sec === 'perfil' && <ProfileSection />}
        {sec === 'servicos' && <ServicesSection />}
        {sec === 'mensagens' && <TemplatesSection />}
        {sec === 'seguranca' && <SecuritySection />}
        {sec === 'dados' && <DataSection />}
      </div>
    </div>
  )
}

function ProfileSection() {
  const { data: profile } = useProfile()
  const save = useSaveProfile()
  const [v, setV] = useState({ display_name: '', salon_name: '', phone: '', approaching_window_days: '7', retention_years: '5' })
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (profile)
      setV({
        display_name: profile.display_name,
        salon_name: profile.salon_name,
        phone: profile.phone ?? '',
        approaching_window_days: String(profile.approaching_window_days),
        retention_years: String(profile.retention_years),
      })
  }, [profile])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    const w = Number(v.approaching_window_days)
    const r = Number(v.retention_years)
    if (!v.display_name.trim()) errs.display_name = 'Obrigatório.'
    if (!v.salon_name.trim()) errs.salon_name = 'Obrigatório.'
    if (v.phone && !normalizePhone(v.phone)) errs.phone = 'Telefone inválido.'
    if (!Number.isInteger(w) || w < 1 || w > 60) errs.approaching_window_days = 'Entre 1 e 60 dias.'
    if (!Number.isInteger(r) || r < 1 || r > 20) errs.retention_years = 'Entre 1 e 20 anos.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    save.mutate({ display_name: v.display_name.trim(), salon_name: v.salon_name.trim(), phone: normalizePhone(v.phone), approaching_window_days: w, retention_years: r })
  }

  return (
    <Card className="max-w-2xl p-5 sm:p-6">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Input label="O seu nome" value={v.display_name} onChange={(e) => setV({ ...v, display_name: e.target.value })} error={errors.display_name} />
        <Input label="Nome do salão" value={v.salon_name} onChange={(e) => setV({ ...v, salon_name: e.target.value })} error={errors.salon_name} hint="Usado nas mensagens às clientes." />
        <Input label="Telefone do salão" type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} error={errors.phone} />
        <Input label="Aviso de manutenção próxima" inputMode="numeric" suffix="dias" value={v.approaching_window_days} onChange={(e) => setV({ ...v, approaching_window_days: e.target.value.replace(/\D/g, '') })} error={errors.approaching_window_days} hint="Estado “Aproximando-se” quando faltam até X dias." />
        <Input label="Retenção de dados" inputMode="numeric" suffix="anos" value={v.retention_years} onChange={(e) => setV({ ...v, retention_years: e.target.value.replace(/\D/g, '') })} error={errors.retention_years} hint="Após este período sem atividade, sugere anonimização." />
        <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={save.isPending}>Guardar</Button></div>
      </form>
    </Card>
  )
}

function ServicesSection() {
  const { data: services = [] } = useServices()
  const [editing, setEditing] = useState<ServiceWithRule | 'new' | null>(null)
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm text-ink-soft">
          Os intervalos são <strong>sugestões configuráveis</strong>, não regras universais. A manutenção de procedimentos químicos deve ser sempre confirmada com avaliação profissional. Pode definir previsões individuais na ficha de cada cliente.
        </p>
        <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Novo serviço</Button>
      </div>
      <Card className="overflow-hidden">
        <ul className="divide-y divide-line/60">
          {services.map((s) => (
            <li key={s.id}>
              <button onClick={() => setEditing(s)} className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left hover:bg-sand/40">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{s.name} {!s.active && <Badge tone="muted">Inativo</Badge>}</p>
                  <p className="text-[13px] text-ink-faint">{SERVICE_CATEGORIES[s.category as ServiceCategory]} · {formatEuro(s.default_price)} · {s.default_duration_minutes} min</p>
                </div>
                {s.rule?.enabled ? (
                  <span className="text-right text-[13px]">
                    <span className="tabular font-medium">{s.rule.min_days}–{s.rule.max_days} dias</span>
                    <span className="block text-ink-faint">recomendado {s.rule.recommended_days}{s.rule.requires_evaluation ? ' · avaliação' : ''}</span>
                  </span>
                ) : (
                  <Badge tone="muted">Sem manutenção</Badge>
                )}
              </button>
            </li>
          ))}
        </ul>
      </Card>
      <ServiceFormModal open={!!editing} service={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function ServiceFormModal({ open, onClose, service }: { open: boolean; onClose: () => void; service: ServiceWithRule | null }) {
  const save = useSaveService()
  const [v, setV] = useState({ name: '', category: 'outro' as ServiceCategory, price: '', duration: '60', active: true, enabled: true, min: '30', rec: '45', max: '60', evaluation: false, notes: '' })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    const r = service?.rule
    setV({
      name: service?.name ?? '',
      category: (service?.category as ServiceCategory) ?? 'outro',
      price: service ? String(service.default_price).replace('.', ',') : '',
      duration: String(service?.default_duration_minutes ?? 60),
      active: service?.active ?? true,
      enabled: r?.enabled ?? true,
      min: String(r?.min_days ?? 30),
      rec: String(r?.recommended_days ?? 45),
      max: String(r?.max_days ?? 60),
      evaluation: r?.requires_evaluation ?? false,
      notes: r?.notes ?? '',
    })
  }, [open, service])

  const submit = async () => {
    const price = parseDecimal(v.price) ?? 0
    const [min, rec, max, dur] = [v.min, v.rec, v.max, v.duration].map(Number)
    if (v.name.trim().length < 2) return setError('Indique o nome do serviço.')
    if (price < 0) return setError('Preço inválido.')
    if (!(dur >= 5 && dur <= 720)) return setError('Duração entre 5 e 720 minutos.')
    if (!(min >= 1 && min <= rec && rec <= max && max <= 730)) return setError('Os intervalos devem respeitar: mínimo ≤ recomendado ≤ máximo (até 730 dias).')
    const ok = await save
      .mutateAsync({
        id: service?.id,
        values: { name: v.name.trim(), category: v.category, default_price: price, default_duration_minutes: dur, active: v.active },
        rule: { enabled: v.enabled, min_days: min, recommended_days: rec, max_days: max, requires_evaluation: v.evaluation, notes: v.notes.trim() || null },
      })
      .catch(() => null)
    if (ok) onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title={service ? 'Editar serviço' : 'Novo serviço'} footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button onClick={submit} loading={save.isPending}>Guardar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Nome" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} fieldClassName="sm:col-span-2" />
        <Select label="Tipo (define o modelo de mensagem)" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value as ServiceCategory })} fieldClassName="sm:col-span-2">
          {Object.entries(SERVICE_CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        <Input label="Preço base" inputMode="decimal" suffix="€" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} />
        <Input label="Duração" inputMode="numeric" suffix="min" value={v.duration} onChange={(e) => setV({ ...v, duration: e.target.value.replace(/\D/g, '') })} />
        <div className="sm:col-span-2"><Switch checked={v.enabled} onChange={(b) => setV({ ...v, enabled: b })} label="Acompanhar manutenção" description="Cria ciclos automáticos após cada atendimento concluído." /></div>
        {v.enabled && (
          <>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <Input label="Mínimo" inputMode="numeric" suffix="dias" value={v.min} onChange={(e) => setV({ ...v, min: e.target.value.replace(/\D/g, '') })} />
              <Input label="Recomendado" inputMode="numeric" suffix="dias" value={v.rec} onChange={(e) => setV({ ...v, rec: e.target.value.replace(/\D/g, '') })} />
              <Input label="Máximo" inputMode="numeric" suffix="dias" value={v.max} onChange={(e) => setV({ ...v, max: e.target.value.replace(/\D/g, '') })} />
            </div>
            <p className="-mt-2 text-[13px] text-ink-faint sm:col-span-2">“Manutenção prevista” a partir do dia recomendado; “Atrasada” depois do máximo.</p>
            <div className="sm:col-span-2"><Switch checked={v.evaluation} onChange={(b) => setV({ ...v, evaluation: b })} label="Conforme avaliação" description="Indica que o intervalo é apenas orientativo." /></div>
            <Textarea label="Notas" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} rows={2} fieldClassName="sm:col-span-2" />
          </>
        )}
        <div className="sm:col-span-2"><Switch checked={v.active} onChange={(b) => setV({ ...v, active: b })} label="Serviço ativo" /></div>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  )
}

function TemplatesSection() {
  const { data: profile } = useProfile()
  const save = useSaveProfile()
  const [key, setKey] = useState<TemplateKey>('retoque_raiz')
  const [drafts, setDrafts] = useState<Partial<Record<TemplateKey, string>>>({})

  useEffect(() => {
    if (profile) setDrafts((profile.message_templates ?? {}) as Partial<Record<TemplateKey, string>>)
  }, [profile])

  const value = drafts[key] ?? DEFAULT_TEMPLATES[key]
  const preview = renderTemplate(value, {
    clientName: 'Ana Silva',
    salonName: profile?.salon_name ?? 'Michelly Hair',
    serviceName: 'Retoque de raiz',
    daysSince: 36,
    lastTreatmentOn: addDays(todayISO(), -36),
    dueOn: addDays(todayISO(), -1),
    services: key === 'varios_servicos' ? ['Retoque de raiz', 'Hidratação'] : null,
    appointmentDate: addDays(todayISO(), 2),
    appointmentTime: '15:30',
  })

  const persist = (next: Partial<Record<TemplateKey, string>>) => {
    const clean = Object.fromEntries(Object.entries(next).filter(([k, t]) => t && t.trim() && t !== DEFAULT_TEMPLATES[k as TemplateKey]))
    save.mutate({ message_templates: clean })
  }

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <Card className="p-5 lg:col-span-3">
        <Select label="Modelo" value={key} onChange={(e) => setKey(e.target.value as TemplateKey)}>
          {(Object.keys(TEMPLATE_KEYS) as TemplateKey[]).map((k) => <option key={k} value={k}>{TEMPLATE_KEYS[k]}{drafts[k] ? ' (personalizado)' : ''}</option>)}
        </Select>
        <Textarea className="mt-4" rows={7} value={value} onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })} aria-label="Texto do modelo" />
        <p className="mt-2 text-xs leading-relaxed text-ink-faint">
          Marcadores: {(APPOINTMENT_TEMPLATE_KEYS as readonly string[]).includes(key)
            ? <>{'{nome}'} {'{servico}'} {'{data_marcacao}'} {'{hora}'} {'{salao}'}</>
            : key === 'varios_servicos' ? <>{'{nome}'} {'{servicos}'} {'{tempo}'} {'{salao}'} {'{disponibilidade}'}</>
            : <>{'{nome}'} {'{servico}'} {'{tempo}'} {'{dias}'} {'{data_ultimo}'} {'{data_prevista}'} {'{salao}'} {'{disponibilidade}'}</>}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => { const n = { ...drafts }; delete n[key]; setDrafts(n); persist(n) }}>Repor original</Button>
          <Button loading={save.isPending} onClick={() => persist(drafts)}>Guardar modelos</Button>
        </div>
      </Card>
      <Card className="p-5 lg:col-span-2">
        <p className="text-xs font-medium tracking-wide text-ink-faint uppercase">Pré-visualização</p>
        <div className="mt-3 rounded-2xl rounded-tl-sm bg-[#e7f8dc] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap text-ink shadow-soft">{preview}</div>
        <p className="mt-3 text-xs text-ink-faint">Exemplo com dados fictícios. Nas mensagens reais são usados apenas dados da ficha da cliente.</p>
      </Card>
    </div>
  )
}

function SecuritySection() {
  const { session } = useAuth()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const change = async (e: React.FormEvent) => {
    e.preventDefault()
    const p = passwordProblem(pw)
    if (p) return setError(p)
    if (pw !== pw2) return setError('As palavras-passe não coincidem.')
    setLoading(true)
    const { error } = await db().auth.updateUser({ password: pw })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    setError(null)
    setPw('')
    setPw2('')
    toast.success('Palavra-passe alterada.')
  }

  return (
    <div className="grid max-w-3xl gap-5">
      <Card className="p-5">
        <p className="font-medium">Sessão</p>
        <p className="mt-1 text-sm text-ink-soft">Ligada como <strong>{session?.user.email}</strong>. A sessão mantém-se neste dispositivo até terminar sessão.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" icon={<LogOut className="size-4" />} onClick={() => db().auth.signOut()}>Terminar sessão</Button>
          <Button variant="ghost" onClick={async () => { await db().auth.signOut({ scope: 'global' }); toast.info('Sessão terminada em todos os dispositivos.') }}>Terminar em todos os dispositivos</Button>
        </div>
      </Card>
      <Card className="p-5">
        <p className="mb-4 font-medium">Alterar palavra-passe</p>
        <form onSubmit={change} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Input label="Nova palavra-passe" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <Input label="Repetir" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
          <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={loading}>Alterar</Button></div>
        </form>
      </Card>
    </div>
  )
}

function DataSection() {
  const { data: clients = [] } = useClients()
  const { data: treatments = [] } = useTreatments()
  const { data: profile } = useProfile()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const today = todayISO()
  const years = profile?.retention_years ?? 5

  const expired = useMemo(() => {
    const last = new Map<string, string>()
    for (const t of treatments) if (!last.get(t.client_id) || t.performed_on > last.get(t.client_id)!) last.set(t.client_id, t.performed_on)
    return clients
      .filter((c) => !c.anonymized_at)
      .map((c) => ({ c, last: last.get(c.id) ?? c.registered_on }))
      .filter((x) => daysBetween(x.last, today) > years * 365)
  }, [clients, treatments, today, years])

  const exportClients = () => {
    const rows = clients.filter((c) => !c.anonymized_at).map((c) => ({ ...c, nif: clientNif(c) ?? '', photo_consent: c.photo_consent ? 'sim' : 'não', marketing_consent: c.marketing_consent ? 'sim' : 'não' }))
    downloadFile(
      `clientes-${today}.csv`,
      toCSV(rows, [
        { key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }, { key: 'instagram', label: 'Instagram' },
        { key: 'nif', label: 'NIF' }, { key: 'registered_on', label: 'Registo' },
        { key: 'photo_consent', label: 'Consent. fotografias' }, { key: 'marketing_consent', label: 'Consent. comunicações' },
      ]),
      'text/csv',
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="p-5">
        <p className="flex items-center gap-2 font-medium"><Database className="size-4" /> Cópias de segurança</p>
        <p className="mt-1 text-sm text-ink-soft">Descarregue regularmente uma cópia completa (JSON) e guarde-a num local seguro e cifrado. O Supabase faz também cópias diárias automáticas no plano pago.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button icon={<Download className="size-4" />} loading={busy} onClick={async () => { setBusy(true); try { await exportBackup(); toast.success('Cópia de segurança descarregada.') } catch (e) { toast.error(friendlyError(e)) } setBusy(false) }}>Cópia completa (JSON)</Button>
          <Button variant="secondary" onClick={exportClients}>Lista de clientes (CSV)</Button>
        </div>
      </Card>
      <Card className="p-5">
        <p className="flex items-center gap-2 font-medium"><ShieldCheck className="size-4" /> Política de retenção</p>
        <p className="mt-1 text-sm text-ink-soft">
          Clientes sem atividade há mais de <strong>{years} anos</strong> devem ser anonimizadas, salvo obrigação legal de conservação.
          Os registos de faturação mantêm-se (sem dados pessoais) para efeitos fiscais.
        </p>
        {expired.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-success-soft px-4 py-3 text-sm text-success">Nenhuma cliente ultrapassou o período de retenção.</p>
        ) : (
          <ul className="mt-4 space-y-1.5">
            {expired.slice(0, 20).map(({ c, last }) => (
              <li key={c.id} className="flex items-center justify-between rounded-2xl bg-warning-soft px-4 py-2 text-sm">
                <span>{c.full_name} · última atividade {formatDate(last)}</span>
                <Link className="font-medium text-warning underline" to={`/clientes/${c.id}?tab=privacidade`}>Rever</Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="Boas práticas de proteção de dados aplicadas" />
        <ul className="grid gap-2 px-5 pb-5 text-sm text-ink-soft sm:grid-cols-2">
          <li>• Acesso exclusivo com email e palavra-passe; sem registo público.</li>
          <li>• Row Level Security: cada registo só é acessível pela própria conta.</li>
          <li>• Fotografias em armazenamento privado, com links temporários de 1 hora.</li>
          <li>• Fotografias só são aceites com consentimento registado (verificado na base de dados).</li>
          <li>• Consentimentos separados (fotografias / comunicações) com histórico automático.</li>
          <li>• Mensagens nunca enviadas automaticamente; contactos só registados após confirmação.</li>
          <li>• Exportação de dados por cliente (acesso/portabilidade) e anonimização/eliminação.</li>
          <li>• Recolha mínima: apenas nome e telefone são necessários; restantes dados opcionais.</li>
        </ul>
      </Card>
    </div>
  )
}
