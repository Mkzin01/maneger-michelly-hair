/**
 * Telefones: guardados no formato internacional (+351912345678).
 * Números portugueses de 9 dígitos recebem automaticamente o indicativo +351.
 */
export function normalizePhone(input: string | null | undefined, defaultCountry = '351'): string | null {
  if (!input) return null
  const trimmed = input.trim()
  if (trimmed === '') return null
  let digits = trimmed.replace(/[^\d+]/g, '')
  if (digits.startsWith('00')) digits = '+' + digits.slice(2)
  if (digits.startsWith('+')) {
    const rest = digits.slice(1).replace(/\D/g, '')
    return /^[1-9]\d{6,14}$/.test(rest) ? `+${rest}` : null
  }
  digits = digits.replace(/\D/g, '')
  if (/^[29]\d{8}$/.test(digits)) return `+${defaultCountry}${digits}`
  if (digits.startsWith(defaultCountry) && digits.length === defaultCountry.length + 9) return `+${digits}`
  return null
}

/** +351912345678 → "912 345 678"; outros países mantêm o indicativo. */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '—'
  if (phone.startsWith('+351') && phone.length === 13) {
    const n = phone.slice(4)
    return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`
  }
  return phone
}

/** Link para abrir o WhatsApp com número e texto preenchidos (envio manual). */
export function whatsappLink(phone: string, message?: string): string {
  const digits = phone.replace(/\D/g, '')
  const base = `https://wa.me/${digits}`
  return message ? `${base}?text=${encodeURIComponent(message)}` : base
}

export function telLink(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}
