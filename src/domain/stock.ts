import { round2 } from '@/lib/format'

export function unitCost(purchasePrice: number, packageSize: number): number {
  if (!packageSize || packageSize <= 0) return 0
  return Math.round((purchasePrice / packageSize) * 1e6) / 1e6
}

export function consumptionCost(quantity: number, cost: number): number {
  return round2(quantity * cost)
}

export type StockLevel = 'ok' | 'baixo' | 'esgotado'

export function stockLevel(p: { quantity_available: number; min_stock: number }): StockLevel {
  if (p.quantity_available <= 0) return 'esgotado'
  if (p.quantity_available <= p.min_stock) return 'baixo'
  return 'ok'
}

export const STOCK_LEVEL = {
  ok: { label: 'Em stock', tone: 'success' },
  baixo: { label: 'Stock baixo', tone: 'warning' },
  esgotado: { label: 'Esgotado', tone: 'danger' },
} as const
