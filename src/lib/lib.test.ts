import { describe, expect, it } from 'vitest'
import { normalizePhone, whatsappLink, formatPhone } from './phone'
import { daysBetween, todayISO, addDays, formatDate, ageOn, nextBirthday, sameDayPreviousMonth } from './dates'
import { parseDecimal, formatEuro } from './format'
import { unitCost, stockLevel, consumptionCost } from '@/domain/stock'

describe('telefone e WhatsApp', () => {
  it('normaliza números portugueses', () => {
    expect(normalizePhone('912 345 678')).toBe('+351912345678')
    expect(normalizePhone('+351 912-345-678')).toBe('+351912345678')
    expect(normalizePhone('00351912345678')).toBe('+351912345678')
    expect(normalizePhone('351912345678')).toBe('+351912345678')
    expect(normalizePhone('+55 11 91234 5678')).toBe('+5511912345678')
    expect(normalizePhone('1234')).toBeNull()
    expect(normalizePhone('')).toBeNull()
  })
  it('formata para leitura', () => {
    expect(formatPhone('+351912345678')).toBe('912 345 678')
  })
  it('gera link do WhatsApp com número e texto codificado', () => {
    expect(whatsappLink('+351912345678', 'Olá, Ana! ❤️ 35 dias & mais')).toBe(
      'https://wa.me/351912345678?text=Ol%C3%A1%2C%20Ana!%20%E2%9D%A4%EF%B8%8F%2035%20dias%20%26%20mais',
    )
    expect(whatsappLink('+351912345678')).toBe('https://wa.me/351912345678')
  })
})

describe('datas (Europe/Lisbon)', () => {
  it('calcula dias desde o último atendimento', () => {
    expect(daysBetween('2026-11-01', '2026-12-07')).toBe(36)
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2) // mudança de hora
  })
  it('hoje em Lisboa, mesmo perto da meia-noite UTC', () => {
    expect(todayISO(new Date('2026-07-10T23:30:00Z'))).toBe('2026-07-11')
    expect(todayISO(new Date('2026-12-10T23:30:00Z'))).toBe('2026-12-10')
  })
  it('soma dias e formata pt-PT', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(formatDate('2026-11-01')).toBe('01/11/2026')
  })
  it('idade e próximo aniversário', () => {
    expect(ageOn('1990-12-08', '2026-12-07')).toBe(35)
    expect(nextBirthday('1990-12-08', '2026-12-07')).toBe('2026-12-08')
    expect(nextBirthday('1990-01-08', '2026-12-07')).toBe('2027-01-08')
  })
})

describe('valores e stock', () => {
  it('aceita vírgula decimal', () => {
    expect(parseDecimal('12,50')).toBe(12.5)
    expect(parseDecimal('abc')).toBeNull()
    expect(formatEuro(12.5)).toMatch(/12,50\s€/)
  })
  it('custo unitário automático', () => {
    expect(unitCost(9, 60)).toBe(0.15)
    expect(unitCost(24.99, 1000)).toBe(0.02499)
    expect(consumptionCost(30, 0.15)).toBe(4.5)
  })
  it('alerta de stock baixo', () => {
    expect(stockLevel({ quantity_available: 50, min_stock: 60 })).toBe('baixo')
    expect(stockLevel({ quantity_available: 0, min_stock: 60 })).toBe('esgotado')
    expect(stockLevel({ quantity_available: 100, min_stock: 60 })).toBe('ok')
  })
})

describe('sameDayPreviousMonth', () => {
  it('mesmo dia, ajustado ao fim de mês e à mudança de ano', () => {
    expect(sameDayPreviousMonth('2026-12-10')).toBe('2026-11-10')
    expect(sameDayPreviousMonth('2026-03-31')).toBe('2026-02-28')
    expect(sameDayPreviousMonth('2028-03-30')).toBe('2028-02-29')
    expect(sameDayPreviousMonth('2027-01-15')).toBe('2026-12-15')
  })
})

describe('NIF', () => {
  it('valida o dígito de controlo e formata', async () => {
    const { isValidNif, cleanNif, formatNif } = await import('./nif')
    expect(isValidNif('123456789')).toBe(true)
    expect(isValidNif('PT 123 456 789')).toBe(true)
    expect(isValidNif('123456780')).toBe(false)
    expect(isValidNif('12345678')).toBe(false)
    expect(cleanNif('PT123.456.789')).toBe('123456789')
    expect(formatNif('501964843')).toBe('501 964 843')
  })
})

describe('NIF nas observações (sem a coluna na base de dados)', () => {
  it('junta e separa sem perder o texto', async () => {
    const { joinNotesNif, splitNotesNif, clientNif, clientNotes } = await import('./nif')
    expect(joinNotesNif('123456789', 'Alérgica a amónia')).toBe('NIF: 123456789\nAlérgica a amónia')
    expect(joinNotesNif('123456789', '')).toBe('NIF: 123456789')
    expect(joinNotesNif(null, '  ')).toBeNull()
    expect(splitNotesNif('NIF: 123456789\nAlérgica a amónia')).toEqual({ nif: '123456789', notes: 'Alérgica a amónia' })
    expect(splitNotesNif('Prefere manhãs')).toEqual({ nif: null, notes: 'Prefere manhãs' })
    expect(clientNif({ notes: 'NIF: 123456789' })).toBe('123456789')
    expect(clientNif({ nif: '501964843', notes: null })).toBe('501964843')
    expect(clientNotes({ notes: 'NIF: 123456789\nNota' })).toBe('Nota')
  })
})
