import { addDays, addMonths, startOfMonth, startOfWeek } from '@/lib/dates'
import { round2 } from '@/lib/format'

/**
 * Controlo financeiro.
 *  - Faturamento: pagamentos recebidos.
 *  - Custos diretos: custo estimado dos produtos consumidos nos atendimentos concluídos.
 *  - Despesas operacionais: despesas registadas, EXCETO compras de produtos para stock
 *    (essas já entram como custo direto quando o produto é consumido — evita dupla contagem).
 *  - Margem estimada = faturamento − custos diretos − despesas operacionais.
 * A margem estimada é um indicador de gestão e NÃO corresponde a lucro líquido contabilístico
 * (não inclui impostos, amortizações, segurança social, etc.).
 */
export interface PaymentLike { amount: number; paid_on: string }
export interface ExpenseLike { amount: number; spent_on: string; category: string }
export interface TreatmentLike {
  performed_on: string
  status: string
  final_price: number | null
  products_cost: number
  service_name: string
}

export interface Range { from: string; to: string }

const inRange = (d: string, r: Range) => d >= r.from && d <= r.to

export interface FinanceSummary {
  revenue: number
  directCosts: number
  operatingExpenses: number
  productPurchases: number
  totalExpenses: number
  grossMargin: number
  estimatedMargin: number
  marginRate: number | null
  completedTreatments: number
  averageTicket: number | null
  expensesByCategory: Record<string, number>
}

export function summarize(
  range: Range,
  payments: PaymentLike[],
  expenses: ExpenseLike[],
  treatments: TreatmentLike[],
): FinanceSummary {
  const revenue = round2(payments.filter((p) => inRange(p.paid_on, range)).reduce((s, p) => s + Number(p.amount), 0))
  const done = treatments.filter((t) => t.status === 'completed' && inRange(t.performed_on, range))
  const directCosts = round2(done.reduce((s, t) => s + Number(t.products_cost), 0))
  const exp = expenses.filter((e) => inRange(e.spent_on, range))
  const expensesByCategory: Record<string, number> = {}
  for (const e of exp) expensesByCategory[e.category] = round2((expensesByCategory[e.category] ?? 0) + Number(e.amount))
  const productPurchases = round2(expensesByCategory.produtos ?? 0)
  const totalExpenses = round2(exp.reduce((s, e) => s + Number(e.amount), 0))
  const operatingExpenses = round2(totalExpenses - productPurchases)
  const grossMargin = round2(revenue - directCosts)
  const estimatedMargin = round2(revenue - directCosts - operatingExpenses)
  return {
    revenue,
    directCosts,
    operatingExpenses,
    productPurchases,
    totalExpenses,
    grossMargin,
    estimatedMargin,
    marginRate: revenue > 0 ? estimatedMargin / revenue : null,
    completedTreatments: done.length,
    averageTicket: done.length ? round2(done.reduce((s, t) => s + Number(t.final_price ?? 0), 0) / done.length) : null,
    expensesByCategory,
  }
}

export type Granularity = 'day' | 'week' | 'month'

export interface SeriesPoint { key: string; revenue: number; expenses: number; directCosts: number; treatments: number }

function bucketKey(date: string, g: Granularity) {
  if (g === 'day') return date
  if (g === 'week') return startOfWeek(date)
  return startOfMonth(date)
}

/** Série temporal (faturamento, despesas, custos e nº de atendimentos) para gráficos. */
export function buildSeries(
  g: Granularity,
  periods: number,
  today: string,
  payments: PaymentLike[],
  expenses: ExpenseLike[],
  treatments: TreatmentLike[],
): SeriesPoint[] {
  const keys: string[] = []
  const last = bucketKey(today, g)
  for (let i = periods - 1; i >= 0; i--) {
    keys.push(g === 'month' ? addMonths(last, -i) : addDays(last, -i * (g === 'week' ? 7 : 1)))
  }
  const map = new Map(keys.map((k) => [k, { key: k, revenue: 0, expenses: 0, directCosts: 0, treatments: 0 }]))
  for (const p of payments) {
    const b = map.get(bucketKey(p.paid_on, g))
    if (b) b.revenue = round2(b.revenue + Number(p.amount))
  }
  for (const e of expenses) {
    const b = map.get(bucketKey(e.spent_on, g))
    if (b && e.category !== 'produtos') b.expenses = round2(b.expenses + Number(e.amount))
  }
  for (const t of treatments) {
    if (t.status !== 'completed') continue
    const b = map.get(bucketKey(t.performed_on, g))
    if (b) {
      b.treatments += 1
      b.directCosts = round2(b.directCosts + Number(t.products_cost))
    }
  }
  return keys.map((k) => map.get(k)!)
}

export interface ServiceProfit {
  service: string
  count: number
  revenue: number
  costs: number
  margin: number
  averagePrice: number
  marginRate: number | null
}

/** Rentabilidade por serviço (valor cobrado − custo dos produtos). */
export function serviceProfitability(treatments: TreatmentLike[], range?: Range): ServiceProfit[] {
  const map = new Map<string, ServiceProfit>()
  for (const t of treatments) {
    if (t.status !== 'completed') continue
    if (range && !inRange(t.performed_on, range)) continue
    const cur = map.get(t.service_name) ?? {
      service: t.service_name, count: 0, revenue: 0, costs: 0, margin: 0, averagePrice: 0, marginRate: null,
    }
    cur.count += 1
    cur.revenue = round2(cur.revenue + Number(t.final_price ?? 0))
    cur.costs = round2(cur.costs + Number(t.products_cost))
    map.set(t.service_name, cur)
  }
  return [...map.values()]
    .map((s) => ({
      ...s,
      margin: round2(s.revenue - s.costs),
      averagePrice: round2(s.revenue / s.count),
      marginRate: s.revenue > 0 ? (s.revenue - s.costs) / s.revenue : null,
    }))
    .sort((a, b) => b.margin - a.margin)
}
