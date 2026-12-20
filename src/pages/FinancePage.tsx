import { useEffect, useMemo, useState } from 'react'
import { Download, Info, Plus, Receipt, Wallet } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useClients, useDeletePayment, useExpenses, usePayments, useSavePayment, useTreatments } from '@/data/hooks'
import { buildSeries, serviceProfitability, summarize, type Granularity } from '@/domain/finance'
import { EXPENSE_CATEGORY, PAYMENT_METHOD, type ExpenseCategory, type PaymentMethod } from '@/domain/constants'
import { addDays, addMonths, endOfMonth, sameDayPreviousMonth, formatDate, formatDateMedium, formatMonth, formatMonthShort, startOfMonth, startOfWeek, todayISO } from '@/lib/dates'
import { formatEuro, formatPercent, parseDecimal } from '@/lib/format'
import { downloadFile, toCSV } from '@/lib/export'
import type { Payment } from '@/lib/types'
import { Badge, Card, CardHeader, EmptyState, PageHeader, PageLoader, Segmented, Stat } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { ChipGroup, Input, Textarea } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Modal'
import { BarSeries } from '@/components/charts'
import { MonthNav } from '@/components/MonthNav'
import { ClientPicker } from '@/components/ClientPicker'
import { useQuickActions } from '@/components/quickActionsContext'

type Period = 'dia' | 'semana' | 'mes' | 'ano'

export default function FinancePage() {
  const today = todayISO()
  const { data: payments = [], isLoading: l1 } = usePayments()
  const { data: expenses = [], isLoading: l2 } = useExpenses()
  const { data: treatments = [], isLoading: l3 } = useTreatments()
  const { data: clients = [] } = useClients()
  const qa = useQuickActions()
  const [period, setPeriod] = useState<Period>('mes')
  const [params] = useSearchParams()
  const mesParam = params.get('mes')
  const [month, setMonth] = useState(mesParam && /^\d{4}-\d{2}$/.test(mesParam) ? `${mesParam}-01` : startOfMonth(today))
  const [tab, setTab] = useState<'pagamentos' | 'despesas' | 'servicos'>('pagamentos')
  const [payment, setPayment] = useState<Payment | 'new' | null>(null)

  const range = useMemo(() => {
    if (period === 'dia') return { from: today, to: today }
    if (period === 'semana') return { from: startOfWeek(today), to: addDays(startOfWeek(today), 6) }
    if (period === 'ano') return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` }
    return { from: month, to: endOfMonth(month) }
  }, [period, month, today])

  const s = useMemo(() => summarize(range, payments, expenses, treatments), [range, payments, expenses, treatments])
  // Mês em curso: comparar com o mesmo período do mês anterior (do dia 1 até ao mesmo dia).
  const currentMonth = period === 'mes' && startOfMonth(today) === range.from
  const prev = useMemo(() => {
    if (!currentMonth) return null
    const from = addMonths(range.from, -1)
    const to = sameDayPreviousMonth(today)
    return { to, s: summarize({ from, to }, payments, expenses, treatments) }
  }, [currentMonth, range.from, today, payments, expenses, treatments])
  const gran: Granularity = period === 'dia' ? 'day' : period === 'semana' ? 'week' : 'month'
  const series = useMemo(
    () =>
      buildSeries(gran, gran === 'day' ? 14 : 12, period === 'mes' ? endOfMonth(month) < today ? endOfMonth(month) : today : today, payments, expenses, treatments).map((p) => ({
        ...p,
        label: gran === 'month' ? formatMonthShort(p.key) : `${p.key.slice(8)}/${p.key.slice(5, 7)}`,
      })),
    [gran, period, month, today, payments, expenses, treatments],
  )
  const services = useMemo(() => serviceProfitability(treatments, range), [treatments, range])
  const clientName = new Map(clients.map((c) => [c.id, c.full_name]))
  const periodPayments = payments.filter((p) => p.paid_on >= range.from && p.paid_on <= range.to)
  const periodExpenses = expenses.filter((e) => e.spent_on >= range.from && e.spent_on <= range.to)

  if (l1 || l2 || l3) return <PageLoader />

  const label = period === 'dia' ? 'hoje' : period === 'semana' ? 'esta semana' : period === 'ano' ? `em ${today.slice(0, 4)}` : formatMonth(month)

  const exportCSV = () => {
    const rows = [
      ...periodPayments.map((p) => ({ tipo: 'Pagamento', data: p.paid_on, descricao: clientName.get(p.client_id ?? '') ?? 'Pagamento', categoria: PAYMENT_METHOD[p.method as PaymentMethod], valor: String(p.amount).replace('.', ',') })),
      ...periodExpenses.map((e) => ({ tipo: 'Despesa', data: e.spent_on, descricao: e.description, categoria: EXPENSE_CATEGORY[e.category as ExpenseCategory], valor: `-${String(e.amount).replace('.', ',')}` })),
    ].sort((a, b) => a.data.localeCompare(b.data))
    downloadFile(`financeiro-${range.from}-${range.to}.csv`, toCSV(rows, [{ key: 'data', label: 'Data' }, { key: 'tipo', label: 'Tipo' }, { key: 'descricao', label: 'Descrição' }, { key: 'categoria', label: 'Categoria/Método' }, { key: 'valor', label: 'Valor (€)' }]), 'text/csv')
  }

  return (
    <div>
      <PageHeader
        title="Financeiro"
        actions={
          <>
            <div className="flex w-full gap-2 sm:w-auto">
              <Button variant="secondary" className="max-sm:px-4" icon={<Download className="size-4" />} onClick={exportCSV} aria-label="Exportar CSV"><span className="max-sm:hidden">CSV</span></Button>
              <Button variant="secondary" className="max-sm:flex-1 max-sm:px-3" icon={<Wallet className="size-4" />} onClick={() => setPayment('new')}>Pagamento</Button>
              <Button className="max-sm:flex-1 max-sm:px-3" icon={<Receipt className="size-4" />} onClick={() => qa.openExpense()}>Despesa</Button>
            </div>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented size="sm" value={period} onChange={setPeriod} options={[{ value: 'dia', label: 'Hoje' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }, { value: 'ano', label: 'Ano' }]} />
        {period === 'mes' && <MonthNav month={month} onChange={setMonth} />}
        {period !== 'mes' && <span className="text-sm text-ink-faint">{formatDateMedium(range.from)} – {formatDateMedium(range.to)}</span>}
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat tone="accent" label={`Faturamento ${label}`} value={formatEuro(s.revenue)} hint={`${periodPayments.length} pagamentos`} />
        <Stat label="Custos diretos (produtos)" value={formatEuro(s.directCosts)} hint={`${s.completedTreatments} atendimentos concluídos`} />
        <Stat label="Margem bruta estimada" value={formatEuro(s.grossMargin)} hint="Faturamento − custos diretos" />
        <Stat label="Despesas operacionais" value={formatEuro(s.operatingExpenses)} hint="Renda, materiais, publicidade, outros" />
        <Stat
          label="Margem estimada"
          value={formatEuro(s.estimatedMargin)}
          hint={
            <>
              {currentMonth && s.estimatedMargin < 0 && <span className="block">Despesas do mês já lançadas; receitas ainda a chegar.</span>}
              {prev ? <span className="block">Mês passado até dia {Number(prev.to.slice(8, 10))}: {formatEuro(prev.s.estimatedMargin)}</span>
                : <span className="block">{s.marginRate !== null ? `${formatPercent(s.marginRate)} do faturamento` : '—'}</span>}
            </>
          }
        />
        <Stat label="Compras de stock" value={formatEuro(s.productPurchases)} hint="Despesas da categoria Produtos" />
      </section>
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-ink-faint">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        A margem estimada é um indicador de gestão (faturamento − custos diretos − despesas operacionais). Não corresponde ao lucro líquido contabilístico: não inclui impostos, contribuições ou amortizações. As compras de stock não são subtraídas para evitar dupla contagem com o custo dos produtos consumidos.
      </p>

      <Card className="mt-6">
        <CardHeader title={`Faturamento ${gran === 'day' ? 'diário' : gran === 'week' ? 'semanal' : 'mensal'}`} subtitle={gran === 'day' ? 'Últimos 14 dias' : gran === 'week' ? 'Últimas 12 semanas' : 'Últimos 12 meses'} />
        <div className="px-3 pb-4"><BarSeries data={series} dataKey="revenue" title="Faturamento" /></div>
      </Card>

      <div className="mt-6">
        <Segmented className="mb-4 w-fit max-w-full" value={tab} onChange={setTab} options={[{ value: 'pagamentos', label: 'Pagamentos', count: periodPayments.length }, { value: 'despesas', label: 'Despesas', count: periodExpenses.length }, { value: 'servicos', label: 'Serviços mais rentáveis' }]} />

        {tab === 'pagamentos' && (
          <Card className="overflow-hidden">
            {periodPayments.length === 0 ? <EmptyState title="Sem pagamentos neste período" /> : (
              <ul className="divide-y divide-line/60">
                {periodPayments.map((p) => (
                  <li key={p.id}>
                    <button onClick={() => setPayment(p)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-sand/50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">{p.client_id ? clientName.get(p.client_id) ?? 'Cliente' : p.notes || 'Pagamento avulso'}</p>
                        <p className="text-[13px] text-ink-faint">{formatDate(p.paid_on)} · {PAYMENT_METHOD[p.method as PaymentMethod]}{p.treatment_id ? '' : ' · sem atendimento associado'}</p>
                      </div>
                      <span className="tabular font-semibold text-success">+{formatEuro(p.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {tab === 'despesas' && (
          <Card className="overflow-hidden">
            {periodExpenses.length === 0 ? <EmptyState title="Sem despesas neste período" action={<Button onClick={() => qa.openExpense()} icon={<Plus className="size-4" />}>Registar despesa</Button>} /> : (
              <ul className="divide-y divide-line/60">
                {periodExpenses.map((e) => (
                  <li key={e.id}>
                    <button onClick={() => qa.openExpense({ expense: e })} className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-sand/50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">{e.description}</p>
                        <p className="text-[13px] text-ink-faint">{formatDate(e.spent_on)}</p>
                      </div>
                      <Badge>{EXPENSE_CATEGORY[e.category as ExpenseCategory]}</Badge>
                      <span className="tabular font-semibold">−{formatEuro(e.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {tab === 'servicos' && (
          <Card className="overflow-x-auto">
            {services.length === 0 ? <EmptyState title="Sem atendimentos concluídos neste período" /> : (
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-line/70 text-left text-xs text-ink-faint">
                    <th className="px-5 py-3 font-medium">Serviço</th>
                    <th className="px-3 py-3 text-right font-medium">Qtd.</th>
                    <th className="px-3 py-3 text-right font-medium">Faturado</th>
                    <th className="px-3 py-3 text-right font-medium">Custos</th>
                    <th className="px-3 py-3 text-right font-medium">Margem</th>
                    <th className="px-5 py-3 text-right font-medium">Margem %</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {services.map((r) => (
                    <tr key={r.service} className="border-b border-line/40 last:border-0">
                      <td className="px-5 py-3 font-medium">{r.service}</td>
                      <td className="px-3 py-3 text-right">{r.count}</td>
                      <td className="px-3 py-3 text-right">{formatEuro(r.revenue)}</td>
                      <td className="px-3 py-3 text-right text-ink-soft">{formatEuro(r.costs)}</td>
                      <td className="px-3 py-3 text-right font-semibold">{formatEuro(r.margin)}</td>
                      <td className="px-5 py-3 text-right">{r.marginRate !== null ? formatPercent(r.marginRate) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        )}
      </div>

      <PaymentFormModal payment={payment === 'new' ? null : payment} open={!!payment} onClose={() => setPayment(null)} />
    </div>
  )
}

function PaymentFormModal({ open, onClose, payment }: { open: boolean; onClose: () => void; payment: Payment | null }) {
  const save = useSavePayment()
  const del = useDeletePayment()
  const [clientId, setClientId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('mbway')
  const [date, setDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setClientId(payment?.client_id ?? null)
    setAmount(payment ? String(payment.amount).replace('.', ',') : '')
    setMethod((payment?.method as PaymentMethod) ?? 'mbway')
    setDate(payment?.paid_on ?? todayISO())
    setNotes(payment?.notes ?? '')
  }, [open, payment])

  const submit = async () => {
    const v = parseDecimal(amount)
    if (!v || v <= 0) return setError('Indique um valor superior a 0 €.')
    const ok = await save.mutateAsync({ id: payment?.id, values: { client_id: clientId, treatment_id: payment?.treatment_id ?? null, amount: v, method, paid_on: date, notes: notes.trim() || null } }).catch(() => null)
    if (ok) onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={payment ? 'Editar pagamento' : 'Registar pagamento'}
      description={payment?.treatment_id ? 'Associado a um atendimento.' : 'Ex.: venda de produto ou sinal de marcação.'}
      size="sm"
      footer={
        <>
          {payment && <Button variant="ghost" className="mr-auto text-danger" loading={del.isPending} onClick={async () => { await del.mutateAsync({ id: payment.id }).catch(() => null); onClose() }}>Eliminar</Button>}
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} loading={save.isPending}>Guardar</Button>
        </>
      }
    >
      <div className="grid gap-4">
        <ClientPicker label="Cliente (opcional)" value={clientId} onChange={setClientId} disabled={!!payment?.treatment_id} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Valor" inputMode="decimal" suffix="€" value={amount} onChange={(e) => setAmount(e.target.value)} error={error} />
          <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <ChipGroup label="Método" value={method} onChange={setMethod} options={(Object.keys(PAYMENT_METHOD) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD[m] }))} />
        <Textarea label="Notas" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </div>
    </Modal>
  )
}
