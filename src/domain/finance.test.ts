import { describe, expect, it } from 'vitest'
import { buildSeries, serviceProfitability, summarize } from './finance'

const payments = [
  { amount: 35, paid_on: '2026-12-01' },
  { amount: 120.5, paid_on: '2026-12-03' },
  { amount: 50, paid_on: '2026-11-30' },
]
const expenses = [
  { amount: 400, spent_on: '2026-12-01', category: 'renda' },
  { amount: 60, spent_on: '2026-12-02', category: 'produtos' },
  { amount: 15.3, spent_on: '2026-12-04', category: 'publicidade' },
]
const treatments = [
  { performed_on: '2026-12-01', status: 'completed', final_price: 35, products_cost: 4.5, service_name: 'Retoque de raiz' },
  { performed_on: '2026-12-03', status: 'completed', final_price: 120.5, products_cost: 22.1, service_name: 'Alisamento' },
  { performed_on: '2026-12-03', status: 'cancelled', final_price: 50, products_cost: 0, service_name: 'Corte' },
  { performed_on: '2026-11-30', status: 'completed', final_price: 50, products_cost: 5, service_name: 'Retoque de raiz' },
]

describe('summarize', () => {
  it('distingue faturamento, custos diretos, despesas e margem estimada', () => {
    const s = summarize({ from: '2026-12-01', to: '2026-12-31' }, payments, expenses, treatments)
    expect(s.revenue).toBe(155.5)
    expect(s.directCosts).toBe(26.6)
    expect(s.productPurchases).toBe(60)
    expect(s.operatingExpenses).toBe(415.3)
    expect(s.totalExpenses).toBe(475.3)
    expect(s.grossMargin).toBe(128.9)
    expect(s.estimatedMargin).toBe(-286.4)
    expect(s.completedTreatments).toBe(2)
    expect(s.averageTicket).toBe(77.75)
  })

  it('sem faturamento a taxa de margem é nula', () => {
    expect(summarize({ from: '2027-01-01', to: '2027-01-31' }, payments, expenses, treatments).marginRate).toBeNull()
  })
})

describe('buildSeries', () => {
  it('agrupa por mês', () => {
    const s = buildSeries('month', 2, '2026-12-07', payments, expenses, treatments)
    expect(s.map((p) => p.key)).toEqual(['2026-11-01', '2026-12-01'])
    expect(s[0].revenue).toBe(50)
    expect(s[1].revenue).toBe(155.5)
    expect(s[1].treatments).toBe(2)
    expect(s[1].expenses).toBe(415.3)
  })
  it('agrupa por semana (segunda-feira)', () => {
    const s = buildSeries('week', 2, '2026-12-07', payments, expenses, treatments)
    expect(s.map((p) => p.key)).toEqual(['2026-11-30', '2026-12-07'])
    expect(s[0].revenue).toBe(205.5)
  })
  it('agrupa por dia', () => {
    const s = buildSeries('day', 3, '2026-12-03', payments, expenses, treatments)
    expect(s.map((p) => p.revenue)).toEqual([35, 0, 120.5])
  })
})

describe('serviceProfitability', () => {
  it('ordena serviços pela margem e ignora cancelados', () => {
    const r = serviceProfitability(treatments)
    expect(r.map((x) => x.service)).toEqual(['Alisamento', 'Retoque de raiz'])
    expect(r[1]).toMatchObject({ count: 2, revenue: 85, costs: 9.5, margin: 75.5, averagePrice: 42.5 })
  })
})
