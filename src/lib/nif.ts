/** Limpa o NIF escrito pela utilizadora ("PT 123 456 789" → "123456789"). */
export function cleanNif(raw: string | null | undefined): string {
  return (raw ?? '').replace(/^\s*PT/i, '').replace(/[\s.-]/g, '')
}

/** NIF português: 9 dígitos com dígito de controlo (módulo 11). */
export function isValidNif(raw: string | null | undefined): boolean {
  const nif = cleanNif(raw)
  if (!/^\d{9}$/.test(nif)) return false
  const sum = [...nif.slice(0, 8)].reduce((s, d, i) => s + Number(d) * (9 - i), 0)
  const r = sum % 11
  return Number(nif[8]) === (r < 2 ? 0 : 11 - r)
}

/** "123456789" → "123 456 789". */
export function formatNif(nif: string | null | undefined): string {
  const n = cleanNif(nif)
  return /^\d{9}$/.test(n) ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : n
}
