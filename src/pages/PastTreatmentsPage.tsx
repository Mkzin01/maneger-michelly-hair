import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, History, Plus, Trash2 } from 'lucide-react'
import { useSaveClient, useSaveTreatmentsBatch, useServices, type SaveTreatmentPayload } from '@/data/hooks'
import { PAYMENT_METHOD, type PaymentMethod } from '@/domain/constants'
import { formatMonth, todayISO } from '@/lib/dates'
import { formatEuro, parseDecimal, round2 } from '@/lib/format'
import { Card, PageLoader } from '@/components/ui/misc'
import { Button, IconButton } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Form'
import { ClientPicker } from '@/components/ClientPicker'
import { useToast } from '@/components/ui/Toast'

interface Row {
  key: string
  date: string
  clientId: string | null
  serviceId: string
  price: string
  paid: boolean
  method: PaymentMethod
}

const newRow = (prev?: Row, date?: string): Row => ({
  key: crypto.randomUUID(),
  date: prev?.date ?? date ?? todayISO(),
  clientId: null,
  serviceId: '',
  price: '',
  paid: prev?.paid ?? true,
  method: prev?.method ?? 'mbway',
})

/**
 * Registo rápido de atendimentos já feitos (antes de usar o sistema ou esquecidos):
 * uma linha por atendimento — data, cliente, serviço, valor e se foi pago — e guarda tudo de uma vez.
 * Contam no financeiro do mês da data e na previsão de manutenção da cliente.
 */
export default function PastTreatmentsPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const toast = useToast()
  const { data: services = [], isLoading } = useServices()
  const saveClient = useSaveClient()
  const save = useSaveTreatmentsBatch()
  const startDate = params.get('data') && params.get('data')! <= todayISO() ? params.get('data')! : undefined
  const [rows, setRows] = useState<Row[]>(() => [newRow(undefined, startDate)])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [done, setDone] = useState<{ count: number; total: number; month: string } | null>(null)

  if (isLoading) return <PageLoader />
  const active = services.filter((s) => s.active)

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const pickService = (r: Row, sid: string) => {
    const svc = services.find((s) => s.id === sid)
    update(r.key, { serviceId: sid, ...(svc && !r.price ? { price: String(svc.default_price).replace('.', ',') } : {}) })
  }
  const createClient = async (r: Row, name: string) => {
    const full = name.trim()
    if (full.length < 2) {
      toast.error('Escreva o nome da cliente para a criar.')
      return
    }
    const c = await saveClient.mutateAsync({ values: { full_name: full, marketing_consent: false, photo_consent: false } }).catch(() => null)
    if (c) update(r.key, { clientId: c.id })
  }

  const total = round2(rows.reduce((s, r) => s + (parseDecimal(r.price) ?? 0), 0))

  const submit = async () => {
    const errs: Record<string, string> = {}
    for (const r of rows) {
      const price = parseDecimal(r.price)
      if (!r.clientId) errs[r.key] = 'Escolha a cliente.'
      else if (!r.serviceId) errs[r.key] = 'Escolha o serviço.'
      else if (!r.date || r.date > todayISO()) errs[r.key] = 'A data não pode ser futura.'
      else if (price === null || price < 0) errs[r.key] = 'Indique o valor.'
    }
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast.error('Verifique as linhas assinaladas.')
      return
    }
    const payloads: SaveTreatmentPayload[] = rows.map((r) => {
      const price = parseDecimal(r.price) ?? 0
      return {
        client_id: r.clientId!,
        service_id: r.serviceId,
        performed_on: r.date,
        status: 'completed',
        price,
        discount: 0,
        products: [],
        payment: r.paid && price > 0 ? { amount: price, method: r.method, paid_on: r.date } : { amount: 0, method: r.method },
      }
    })
    const ok = await save.mutateAsync(payloads).then(() => true, () => false)
    if (!ok) return
    const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))].sort()
    setDone({ count: rows.length, total, month: `${months[months.length - 1]}-01` })
    const last = rows[rows.length - 1]
    setRows([newRow(last)])
    setErrors({})
  }

  return (
    <div className="mx-auto max-w-3xl">
      <button type="button" onClick={() => navigate(-1)} className="mb-4 hidden items-center gap-1.5 text-sm text-ink-soft hover:text-ink lg:inline-flex"><ArrowLeft className="size-4" /> Voltar</button>
      <h1 className="text-[2.1rem] leading-none font-semibold sm:text-[2.6rem]">Atendimentos já feitos</h1>
      <p className="mt-2 mb-5 text-[15px] text-ink-soft">
        Registe de uma vez os serviços que fez antes de usar o sistema. Contam no financeiro do mês e na previsão de manutenção de cada cliente.
      </p>

      {done && (
        <Card className="mb-4 flex items-start gap-3 border-success/30 bg-success-soft/60 p-4">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
          <div className="min-w-0 text-[15px]">
            <p className="font-semibold">{done.count === 1 ? '1 atendimento registado' : `${done.count} atendimentos registados`} · {formatEuro(done.total)}</p>
            <p className="text-ink-soft">
              Pode continuar a adicionar ou <Link to={`/financeiro?mes=${done.month.slice(0, 7)}`} className="font-medium text-rose-700 underline">ver o financeiro de {formatMonth(done.month)}</Link>.
            </p>
          </div>
        </Card>
      )}

      <ol className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.key}>
            <Card className="grid gap-3 p-4" aria-label={`Atendimento ${i + 1}`}>
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-semibold tracking-wide text-ink-faint uppercase">Atendimento {i + 1}</p>
                {rows.length > 1 && (
                  <IconButton label={`Remover atendimento ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} className="-my-2 text-danger">
                    <Trash2 className="size-[18px]" />
                  </IconButton>
                )}
              </div>
              <ClientPicker value={r.clientId} onChange={(id) => update(r.key, { clientId: id })} onCreateNew={(name) => createClient(r, name)} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1.4fr_0.8fr]">
                <Input label="Data" type="date" max={todayISO()} value={r.date} onChange={(e) => update(r.key, { date: e.target.value })} />
                <Select label="Serviço" value={r.serviceId} onChange={(e) => pickService(r, e.target.value)} fieldClassName="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                  <option value="">Escolher…</option>
                  {active.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
                <Input label="Valor" inputMode="decimal" suffix="€" value={r.price} onChange={(e) => update(r.key, { price: e.target.value })} placeholder="0,00" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-line bg-white px-4 text-[15px]">
                  <input type="checkbox" className="size-[18px] accent-ink" checked={r.paid} onChange={(e) => update(r.key, { paid: e.target.checked })} />
                  Pago
                </label>
                {r.paid && (
                  <Select aria-label="Método de pagamento" value={r.method} onChange={(e) => update(r.key, { method: e.target.value as PaymentMethod })} fieldClassName="min-w-0 flex-1 sm:flex-none" className="h-11">
                    {(Object.keys(PAYMENT_METHOD) as PaymentMethod[]).map((m) => <option key={m} value={m}>{PAYMENT_METHOD[m]}</option>)}
                  </Select>
                )}
              </div>
              {errors[r.key] && <p className="text-[13px] text-danger">{errors[r.key]}</p>}
            </Card>
          </li>
        ))}
      </ol>

      <Button variant="secondary" className="mt-3 w-full" icon={<Plus className="size-4" />} onClick={() => setRows((rs) => [...rs, newRow(rs[rs.length - 1])])}>
        Adicionar outro atendimento
      </Button>
      <p className="mt-2 text-center text-[13px] text-ink-faint">O novo atendimento usa a mesma data e forma de pagamento do anterior.</p>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10 mt-5 lg:bottom-4">
        <Button className="w-full shadow-lg" size="lg" icon={<History className="size-5" />} onClick={submit} disabled={save.isPending}>
          {save.isPending ? 'A guardar…' : `Guardar ${rows.length === 1 ? '1 atendimento' : `${rows.length} atendimentos`} · ${formatEuro(total)}`}
        </Button>
      </div>
      <p className="mt-4 mb-2 text-center text-[13px] text-ink-faint">
        Precisa de produtos, fórmula ou fotografias? Use o <Link to="/atendimentos/novo" className="underline">registo completo</Link>.
      </p>
    </div>
  )
}
