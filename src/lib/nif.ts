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

// ---------------------------------------------------------------------------
// Enquanto a base de dados não tem a coluna `nif` (atualização SQL por aplicar),
// o NIF fica guardado na primeira linha das observações: "NIF: 123456789".
// ---------------------------------------------------------------------------

const NOTES_LINE = /^NIF: (\d{9})(?:\r?\n|$)/

/** Separa o NIF guardado nas observações do resto do texto. */
export function splitNotesNif(notes: string | null | undefined): { nif: string | null; notes: string } {
  const text = notes ?? ''
  const m = NOTES_LINE.exec(text)
  return m ? { nif: m[1], notes: text.slice(m[0].length) } : { nif: null, notes: text }
}

/** Junta o NIF no início das observações. */
export function joinNotesNif(nif: string | null, notes: string): string | null {
  const rest = notes.trim()
  const out = nif ? `NIF: ${nif}${rest ? `\n${rest}` : ''}` : rest
  return out || null
}

/** NIF de uma cliente, venha da coluna própria ou das observações. */
export function clientNif(c: { nif?: string | null; notes: string | null }): string | null {
  return c.nif || splitNotesNif(c.notes).nif
}

/** Observações sem a linha do NIF (para mostrar). */
export function clientNotes(c: { notes: string | null }): string {
  return splitNotesNif(c.notes).notes
}
