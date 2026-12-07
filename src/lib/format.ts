import { LOCALE } from './dates'

const currency = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR' })
const number = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 })

export const formatEuro = (v: number | null | undefined) => currency.format(Number(v ?? 0))
export const formatNumber = (v: number | null | undefined) => number.format(Number(v ?? 0))
export const formatPercent = (v: number | null | undefined) => percent.format(Number(v ?? 0))

/** Arredonda a cêntimos evitando erros de vírgula flutuante. */
export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100

/** Aceita "12,50" ou "12.50". */
export function parseDecimal(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const cleaned = value.trim().replace(/\s/g, '').replace('€', '').replace(',', '.')
  if (cleaned === '') return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

export const UNIT_LABEL: Record<string, string> = { ml: 'ml', g: 'g', un: 'un.' }

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

/** Remove acentos para pesquisas. */
export function normalizeSearch(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}
