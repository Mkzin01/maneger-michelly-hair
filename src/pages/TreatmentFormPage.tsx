import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Camera, Plus, Trash2 } from 'lucide-react'
import {
  useAppointments, useClients, useDeleteTreatment, usePayments, useProducts, useServices, useTreatment, useUploadPhotos,
  useSaveTreatment, type SaveTreatmentPayload,
} from '@/data/hooks'
import { PAYMENT_METHOD, type PaymentMethod } from '@/domain/constants'
import { consumptionCost } from '@/domain/stock'
import { addDays, formatDate, toLisbonDate, todayISO } from '@/lib/dates'
import { formatEuro, formatNumber, parseDecimal, round2, UNIT_LABEL } from '@/lib/format'
import { Card, PageLoader } from '@/components/ui/misc'
import { Button, IconButton } from '@/components/ui/Button'
import { ChipGroup, Field, Input, Select, Switch, Textarea } from '@/components/ui/Form'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ClientPicker } from '@/components/ClientPicker'
import { useQuickActions } from '@/components/quickActionsContext'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'

interface ProductLine { key: string; id?: string; product_id: string; quantity: string; snapshotName?: string; snapshotCost?: number; unit?: string }

const COLOR_CATEGORIES = ['retoque_raiz', 'coloracao', 'madeixas', 'balayage']

export default function TreatmentFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const qa = useQuickActions()
  const toast = useToast()

  const { data: services = [], isLoading: loadingServices } = useServices()
  const { data: products = [] } = useProducts()
  const { data: clients = [] } = useClients()
  const { data: appointments = [] } = useAppointments()
  const { data: payments = [] } = usePayments()
  const existing = useTreatment(id)
  const save = useSaveTreatment()
  const del = useDeleteTreatment()
  const upload = useUploadPhotos()

  const [clientId, setClientId] = useState<string | null>(params.get('cliente'))
  const [appointmentId, setAppointmentId] = useState<string | null>(params.get('marcacao'))
  const [serviceId, setServiceId] = useState<string>(params.get('servico') ?? '')
  const [date, setDate] = useState(todayISO())
  const [price, setPrice] = useState('')
  const [discount, setDiscount] = useState('')
  const [description, setDescription] = useState('')
  const [formula, setFormula] = useState('')
  const [notes, setNotes] = useState('')
  const [nextDate, setNextDate] = useState('')
  const [lines, setLines] = useState<ProductLine[]>([])
  const [paid, setPaid] = useState(true)
  const [method, setMethod] = useState<PaymentMethod>('mbway')
  const [paidAmount, setPaidAmount] = useState('')
  const [paidTouched, setPaidTouched] = useState(false)
  const paidTouchedRef = useRef(false)
  const [status, setStatus] = useState<'completed' | 'cancelled' | 'no_show'>('completed')
  const [beforeFiles, setBeforeFiles] = useState<File[]>([])
  const [afterFiles, setAfterFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmDelete, setConfirmDelete] = useState(false)
  const initialized = useRef(false)

  // Pré-preenchimento a partir da marcação.
  useEffect(() => {
    if (id || initialized.current || !appointmentId || !appointments.length || !services.length) return
    const a = appointments.find((x) => x.id === appointmentId)
    if (!a) return
    initialized.current = true
    setClientId(a.client_id)
    if (a.service_id) setServiceId(a.service_id)
    setDate(toLisbonDate(new Date(a.starts_at)))
    const svc = services.find((s) => s.id === a.service_id)
    const p = a.expected_price ?? svc?.default_price
    if (p != null) setPrice(String(p).replace('.', ','))
  }, [id, appointmentId, appointments, services])

  // Pré-preenchimento de serviço por parâmetro.
  useEffect(() => {
    if (id || initialized.current || appointmentId || !services.length) return
    initialized.current = true
    const svc = services.find((s) => s.id === serviceId)
    if (svc) setPrice(String(svc.default_price).replace('.', ','))
  }, [id, appointmentId, services, serviceId])

  // Edição.
  useEffect(() => {
    const t = existing.data
    if (!t || initialized.current) return
    initialized.current = true
    setClientId(t.client_id)
    setAppointmentId(t.appointment_id)
    setServiceId(t.service_id ?? '')
    setDate(t.performed_on)
    setPrice(String(t.price).replace('.', ','))
    setDiscount(Number(t.discount) ? String(t.discount).replace('.', ',') : '')
    setDescription(t.description ?? '')
    setFormula(t.color_formula ?? '')
    setNotes(t.technical_notes ?? '')
    setNextDate(t.next_maintenance_on ?? '')
    setStatus(t.status as 'completed')
    setLines(t.products.map((p) => ({ key: p.id, id: p.id, product_id: p.product_id ?? '', quantity: String(p.quantity).replace('.', ','), snapshotName: p.product_name, snapshotCost: Number(p.unit_cost), unit: p.unit })))
    const pay = payments.find((p) => p.treatment_id === t.id)
    setPaid(!!pay)
    if (pay) {
      setMethod(pay.method as PaymentMethod)
      setPaidAmount(String(pay.amount).replace('.', ','))
      paidTouchedRef.current = true
      setPaidTouched(true)
    }
  }, [existing.data, payments])

  const service = services.find((s) => s.id === serviceId) ?? null
  const client = clients.find((c) => c.id === clientId) ?? null
  const priceN = parseDecimal(price) ?? 0
  const discountN = parseDecimal(discount) ?? 0
  const total = round2(Math.max(priceN - discountN, 0))

  // O valor recebido acompanha o total até ser alterado à mão ou vir de um pagamento já registado.
  // (Lê o ref: no mesmo ciclo em que a edição carrega o pagamento, o estado ainda não mudou.)
  useEffect(() => {
    if (!paidTouchedRef.current) setPaidAmount(total ? String(total).replace('.', ',') : '')
  }, [total, paidTouched])

  const lineInfo = (l: ProductLine) => {
    const p = products.find((x) => x.id === l.product_id)
    const qty = parseDecimal(l.quantity) ?? 0
    // Linhas existentes mantêm o custo histórico.
    const cost = l.id && l.snapshotCost !== undefined ? l.snapshotCost : Number(p?.unit_cost ?? 0)
    return { p, qty, cost, total: consumptionCost(qty, cost), unit: p?.unit ?? l.unit ?? 'un' }
  }
  const productsCost = round2(lines.reduce((s, l) => s + lineInfo(l).total, 0))

  const defaultNext = service?.rule?.enabled ? addDays(date, service.rule.recommended_days) : null

  const pickService = (sid: string) => {
    setServiceId(sid)
    const svc = services.find((s) => s.id === sid)
    if (svc && (!price || !id)) setPrice(String(svc.default_price).replace('.', ','))
  }

  const updateLine = (key: string, patch: Partial<ProductLine>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch, ...(patch.product_id !== undefined || patch.quantity !== undefined ? { id: undefined } : {}) } : l)))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!clientId) errs.client = 'Selecione a cliente.'
    if (!serviceId) errs.service = 'Selecione o serviço realizado.'
    if (parseDecimal(price) === null || priceN < 0) errs.price = 'Indique o valor cobrado.'
    if (discountN < 0 || discountN > priceN) errs.discount = 'O desconto não pode ser superior ao valor.'
    if (nextDate && nextDate <= date) errs.next = 'A próxima manutenção tem de ser depois do atendimento.'
    // A quantidade é opcional: linhas sem quantidade (ou vazias) não são guardadas nem descontam stock.
    const blank = (l: ProductLine) => !l.quantity.trim()
    lines.forEach((l) => {
      if (blank(l)) return
      if (!l.product_id && !l.id) errs[`line-${l.key}`] = 'Escolha o produto.'
      else if (!(parseDecimal(l.quantity)! > 0)) errs[`line-${l.key}`] = 'Quantidade inválida.'
    })
    const paidN = parseDecimal(paidAmount) ?? 0
    if (paid && status === 'completed' && !(paidN > 0)) errs.paid = 'Indique o valor recebido.'
    const photosRequested = beforeFiles.length + afterFiles.length > 0
    if (photosRequested && !client?.photo_consent) errs.photos = 'A cliente não autorizou fotografias.'
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast.error('Verifique os campos assinalados.')
      return
    }

    const payload: SaveTreatmentPayload = {
      client_id: clientId!,
      appointment_id: appointmentId,
      service_id: serviceId,
      performed_on: date,
      status,
      description: description.trim() || null,
      price: priceN,
      discount: discountN,
      color_formula: formula.trim() || null,
      technical_notes: notes.trim() || null,
      next_maintenance_on: nextDate || null,
      products: lines.filter((l) => !blank(l)).map((l) => {
        const info = lineInfo(l)
        return { id: l.id, product_id: l.product_id || null, product_name: info.p?.name ?? l.snapshotName, unit: info.unit, quantity: info.qty, unit_cost: info.cost }
      }),
      payment: paid && status === 'completed' ? { amount: paidN, method, paid_on: date } : { amount: 0, method },
    }
    const savedId = await save.mutateAsync({ id, payload }).catch(() => null)
    if (!savedId) return
    if (photosRequested) {
      if (beforeFiles.length) await upload.mutateAsync({ clientId: clientId!, treatmentId: savedId, kind: 'antes', takenOn: date, files: beforeFiles }).catch(() => null)
      if (afterFiles.length) await upload.mutateAsync({ clientId: clientId!, treatmentId: savedId, kind: 'depois', takenOn: date, files: afterFiles }).catch(() => null)
    }
    // Vindo do modo salão (iPad), volta à agenda do dia em vez da ficha da cliente.
    const back = params.get('voltar')
    navigate(back && back.startsWith('/') && !back.startsWith('//') ? back : `/clientes/${clientId}?tab=historico`, { replace: true })
  }

  if (loadingServices || (id && existing.isLoading)) return <PageLoader />

  const activeServices = services.filter((s) => s.active || s.id === serviceId)
  const showFormula = !service || COLOR_CATEGORIES.includes(service.category) || !!formula

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-3xl">
      <button type="button" onClick={() => navigate(-1)} className="mb-4 hidden lg:inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="size-4" /> Voltar</button>
      <h1 className="mb-6 text-[2.1rem] leading-none font-semibold sm:text-[2.6rem]">{id ? 'Editar atendimento' : 'Novo atendimento'}</h1>

      <div className="space-y-5">
        <Card className="grid gap-5 p-5">
          <ClientPicker value={clientId} onChange={setClientId} error={errors.client} disabled={!!appointmentId && !id} onCreateNew={(name) => qa.openClient({ initialName: name, onSaved: (c) => setClientId(c.id) })} />
          <ChipGroup
            label={<>Serviço realizado <span className="text-rose-600">*</span></>}
            value={serviceId || null}
            onChange={pickService}
            options={activeServices.map((s) => ({ value: s.id, label: s.name }))}
          />
          {errors.service && <p className="-mt-3 text-[13px] text-danger">{errors.service}</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Input label="Data" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} fieldClassName="col-span-2 sm:col-span-1" />
            <Input label="Valor" inputMode="decimal" suffix="€" value={price} onChange={(e) => setPrice(e.target.value)} error={errors.price} placeholder="0,00" />
            <Input label="Desconto" inputMode="decimal" suffix="€" value={discount} onChange={(e) => setDiscount(e.target.value)} error={errors.discount} placeholder="0,00" />
            <Field label="Total">
              <div className="tabular flex h-12 items-center rounded-2xl bg-sand px-4 font-semibold">{formatEuro(total)}</div>
            </Field>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-[15px] font-semibold">Produtos utilizados</p>
              <p className="text-[13px] text-ink-faint">Opcional. Só os produtos com quantidade descontam stock.</p>
            </div>
            <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setLines((ls) => [...ls, { key: crypto.randomUUID(), product_id: '', quantity: '' }])}>Produto</Button>
          </div>
          {lines.length === 0 ? (
            <p className="rounded-2xl bg-sand/60 px-4 py-3 text-sm text-ink-faint">Nenhum produto adicionado.</p>
          ) : (
            <ul className="space-y-3">
              {lines.map((l) => {
                const info = lineInfo(l)
                const lowAfter = info.p && info.qty > 0 && Number(info.p.quantity_available) - (l.id ? 0 : info.qty) < 0
                return (
                  <li key={l.key} className="rounded-2xl border border-line/70 bg-ivory p-3">
                    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                      <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                      <Select aria-label="Produto" value={l.product_id} onChange={(e) => updateLine(l.key, { product_id: e.target.value })} className="w-full truncate">
                        <option value="">{l.snapshotName && !l.product_id ? `${l.snapshotName} (removido do catálogo)` : 'Escolher produto…'}</option>
                        {products.filter((p) => p.active || p.id === l.product_id).map((p) => (
                          <option key={p.id} value={p.id}>{p.name}{p.brand ? ` · ${p.brand}` : ''} ({formatNumber(p.quantity_available)} {UNIT_LABEL[p.unit]})</option>
                        ))}
                      </Select>
                      </div>
                      <div className="min-w-0 flex-1 sm:w-32 sm:flex-none">
                        <Input aria-label="Quantidade" inputMode="decimal" suffix={UNIT_LABEL[info.unit]} value={l.quantity} onChange={(e) => updateLine(l.key, { quantity: e.target.value })} placeholder="Opcional" />
                      </div>
                      <IconButton label="Remover produto" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="text-danger"><Trash2 className="size-[18px]" /></IconButton>
                    </div>
                    <div className="mt-2 flex flex-wrap justify-between gap-2 px-1 text-[13px]">
                      <span className="text-ink-faint">{info.cost ? `${formatEuro(info.cost)} / ${UNIT_LABEL[info.unit]}` : ''}{l.id ? ' · preço histórico' : ''}</span>
                      <span className="tabular font-medium">{formatEuro(info.total)}</span>
                    </div>
                    {l.product_id && !l.quantity.trim() && <p className="px-1 text-[13px] text-ink-faint">Sem quantidade: este produto não é registado nem desconta stock.</p>}
                    {errors[`line-${l.key}`] && <p className="px-1 text-[13px] text-danger">{errors[`line-${l.key}`]}</p>}
                    {lowAfter && <p className="px-1 text-[13px] text-warning">Atenção: o stock registado ficará negativo — reveja o inventário.</p>}
                  </li>
                )
              })}
            </ul>
          )}
          <div className="mt-4 flex justify-between border-t border-line/60 pt-3 text-sm">
            <span className="text-ink-soft">Custo estimado dos produtos</span>
            <span className="tabular font-semibold">{formatEuro(productsCost)}</span>
          </div>
          {total > 0 && <p className="mt-1 text-right text-xs text-ink-faint">Margem estimada deste atendimento: {formatEuro(round2(total - productsCost))}</p>}
        </Card>

        <Card className="grid gap-4 p-5">
          {showFormula && <Textarea label="Fórmula de coloração" value={formula} onChange={(e) => setFormula(e.target.value)} rows={2} className="font-mono text-sm" placeholder="Ex.: 7.1 (30 g) + 7.0 (10 g) + oxidante 20 vol (60 ml), 35 min" />}
          <Textarea label="Descrição do serviço" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          <Textarea label="Observações técnicas" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Reação do cabelo, sensibilidade, recomendações…" />
          <Input
            label="Próxima manutenção recomendada (opcional)"
            type="date"
            min={addDays(date, 1)}
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
            error={errors.next}
            hint={defaultNext ? `Sem data definida, usa o intervalo do serviço: ${formatDate(defaultNext)} (${service!.rule!.recommended_days} dias)${service!.rule!.requires_evaluation ? ' — indicativo, requer avaliação' : ''}.` : 'Este serviço não tem acompanhamento de manutenção automático.'}
          />
        </Card>

        <Card className="grid gap-4 p-5">
          <Switch checked={paid && status === 'completed'} onChange={setPaid} disabled={status !== 'completed'} label="Pagamento recebido" description="Regista o pagamento no financeiro." />
          {paid && status === 'completed' && (
            <>
              <ChipGroup label="Método" value={method} onChange={setMethod} options={(Object.keys(PAYMENT_METHOD) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD[m] }))} />
              <Input label="Valor recebido" inputMode="decimal" suffix="€" value={paidAmount} onChange={(e) => { setPaidAmount(e.target.value); paidTouchedRef.current = true; setPaidTouched(true) }} error={errors.paid} fieldClassName="max-w-xs" />
            </>
          )}
        </Card>

        {!id && (
          <Card className="grid gap-3 p-5">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Camera className="size-4 text-rose-600" /> Fotografias (opcional)</p>
            {client && !client.photo_consent ? (
              <p className="text-sm text-ink-faint">A cliente não autorizou fotografias.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <FilePick label="Antes" files={beforeFiles} onChange={setBeforeFiles} />
                <FilePick label="Depois" files={afterFiles} onChange={setAfterFiles} />
              </div>
            )}
            {errors.photos && <p className="text-[13px] text-danger">{errors.photos}</p>}
          </Card>
        )}

        {id && (
          <Card className="p-5">
            <ChipGroup
              label="Estado do atendimento"
              value={status}
              onChange={setStatus}
              options={[{ value: 'completed', label: 'Concluído' }, { value: 'cancelled', label: 'Cancelado' }, { value: 'no_show', label: 'Falta' }]}
            />
            <p className="mt-2 text-[13px] text-ink-faint">Apenas atendimentos concluídos contam para o histórico e para os ciclos de manutenção.</p>
          </Card>
        )}
      </div>

      <div className="sticky bottom-20 z-20 mt-6 flex gap-2 rounded-3xl border border-line/70 bg-ivory/95 p-3 shadow-lift backdrop-blur lg:bottom-4">
        {id && <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>Eliminar</Button>}
        <Button type="submit" size="lg" className={cn('flex-1')} loading={save.isPending || upload.isPending}>
          {id ? 'Guardar alterações' : `Registar atendimento · ${formatEuro(total)}`}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Eliminar atendimento?"
        description="O stock dos produtos utilizados será reposto e o ciclo de manutenção recalculado. O pagamento associado é mantido no financeiro (sem ligação)."
        danger
        confirmLabel="Eliminar"
        loading={del.isPending}
        onConfirm={async () => {
          const ok = await del.mutateAsync({ id: id! }).catch(() => null)
          setConfirmDelete(false)
          if (ok !== null) navigate(`/clientes/${clientId}?tab=historico`, { replace: true })
        }}
      />
    </form>
  )
}

function FilePick({ label, files, onChange }: { label: string; files: File[]; onChange: (f: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const preview = useMemo(() => (files[0] ? URL.createObjectURL(files[0]) : null), [files])
  return (
    <button type="button" onClick={() => ref.current?.click()} className="relative flex aspect-[4/3] flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border-2 border-dashed border-line bg-white text-sm text-ink-soft">
      <input ref={ref} type="file" accept="image/*" multiple className="hidden" onChange={(e) => onChange(Array.from(e.target.files ?? []).slice(0, 6))} aria-label={`Fotografias ${label}`} />
      {preview ? <img src={preview} alt="" className="absolute inset-0 size-full object-cover" /> : <Camera className="size-5 text-rose-500" />}
      <span className={cn('relative rounded-full px-2.5 py-0.5 font-medium', preview && 'bg-ink/70 text-white')}>{label}{files.length > 1 ? ` (${files.length})` : ''}</span>
    </button>
  )
}
