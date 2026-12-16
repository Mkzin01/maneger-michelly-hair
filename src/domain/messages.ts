import { firstName } from '@/lib/format'
import { formatDate, formatDateLong } from '@/lib/dates'
import type { MaintenanceStatus } from './maintenance'

/**
 * Geração de mensagens personalizadas a partir dos dados reais da ficha.
 * As mensagens NUNCA são enviadas automaticamente: a Michelly revê, edita e
 * envia manualmente pelo WhatsApp.
 *
 * Marcadores disponíveis nos modelos:
 *   {nome}            primeiro nome da cliente
 *   {servico}         nome do serviço (em minúsculas)
 *   {tempo}           "cerca de 35 dias", "cerca de 3 meses"
 *   {dias}            número de dias desde o último atendimento
 *   {data_ultimo}     data do último atendimento (dd/mm/aaaa)
 *   {data_prevista}   data prevista da manutenção (dd/mm/aaaa)
 *   {salao}           nome do salão
 *   {disponibilidade} frase sobre horários livres (só se a Michelly a ativar)
 *   {data_marcacao}   dia da marcação ("sexta-feira, 12 de dezembro")
 *   {hora}            hora da marcação ("15:30")
 *   {servicos}        vários serviços ("retoque de raiz e hidratação")
 */
export const TEMPLATE_KEYS = {
  retoque_raiz: 'Retoque de raiz',
  alisamento: 'Alisamento',
  madeixas: 'Madeixas',
  balayage: 'Balayage',
  coloracao: 'Coloração',
  hidratacao: 'Hidratação',
  tratamento: 'Tratamento capilar',
  geral: 'Outros serviços',
  varios_servicos: 'Vários serviços em falta',
  atrasada: 'Cliente atrasada',
  sem_historico: 'Sem histórico de atendimentos',
  confirmacao_marcacao: 'Confirmação de marcação',
  lembrete_marcacao: 'Lembrete de marcação (no próprio dia)',
} as const
export type TemplateKey = keyof typeof TEMPLATE_KEYS

export const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  retoque_raiz:
    'Olá, {nome}! Tudo bem? Já passaram {tempo} desde o teu último retoque de raiz na {salao}. Está a aproximar-se o momento de avaliarmos a manutenção da tua cor.{disponibilidade} Gostarias de reservar o teu?',
  alisamento:
    'Olá, {nome}! Como está o teu cabelo? Já passou algum tempo desde o teu último alisamento connosco e gostaríamos de saber como está o resultado. Se quiseres, podemos avaliar quando será o momento ideal para a próxima manutenção.{disponibilidade}',
  madeixas:
    'Olá, {nome}! Tudo bem? Já faz algum tempo desde as tuas últimas madeixas na {salao}. Como está a evolução da cor? Se estiveres a pensar renovar o visual, podemos avaliar o teu cabelo e encontrar o melhor momento para uma nova sessão.{disponibilidade}',
  balayage:
    'Olá, {nome}! Tudo bem? Já faz algum tempo desde o teu último balayage na {salao}. Como está a evolução da cor? Se estiveres a pensar renovar o visual, podemos avaliar o teu cabelo e encontrar o melhor momento para uma nova sessão.{disponibilidade}',
  coloracao:
    'Olá, {nome}! Tudo bem? Já passaram {tempo} desde a tua última coloração na {salao}. Como está a tua cor? Se quiseres, podemos avaliar juntas o momento ideal para a manutenção.{disponibilidade}',
  hidratacao:
    'Olá, {nome}! Tudo bem? Já passaram {tempo} desde a tua última hidratação na {salao}. Que tal voltarmos a dar um mimo ao teu cabelo?{disponibilidade} Gostarias de marcar?',
  tratamento:
    'Olá, {nome}! Tudo bem? Já passaram {tempo} desde o teu último tratamento capilar na {salao}. Como está a responder o teu cabelo? Podemos fazer uma nova avaliação para perceber qual o melhor passo seguinte.{disponibilidade}',
  geral:
    'Olá, {nome}! Tudo bem? Já passaram {tempo} desde o teu último atendimento na {salao} ({servico}). Gostaríamos de saber como estás e se gostarias de marcar uma nova visita.{disponibilidade}',
  varios_servicos:
    'Olá, {nome}! Tudo bem? Já passaram {tempo} desde a tua última visita à {salao} e está na altura de voltarmos a cuidar do teu cabelo: {servicos}. Se quiseres, podemos fazer tudo na mesma marcação.{disponibilidade} Gostarias de reservar?',
  atrasada:
    'Olá, {nome}! Já sentimos a tua falta na {salao}! Já passou o período que tínhamos previsto para a tua manutenção. Gostaríamos de saber como está o teu cabelo e se gostarias de agendar uma visita connosco.{disponibilidade}',
  sem_historico:
    'Olá, {nome}! Tudo bem? Gostaríamos de saber como estás e se gostarias de marcar uma visita na {salao}.{disponibilidade}',
  confirmacao_marcacao:
    'Olá, {nome}! A tua marcação na {salao} está confirmada: {servico}, {data_marcacao}, às {hora}. Se precisares de alterar, avisa-me por aqui. Até breve!',
  lembrete_marcacao:
    'Olá, {nome}! Só para lembrar: hoje às {hora} tens a tua marcação de {servico} na {salao}. Até já!',
}

/** Modelos de mensagem ligados a uma marcação (não fazem parte da inteligência de manutenção). */
export const APPOINTMENT_TEMPLATE_KEYS = ['confirmacao_marcacao', 'lembrete_marcacao'] as const
export type AppointmentMessageKind = (typeof APPOINTMENT_TEMPLATE_KEYS)[number]

/** serviceId especial: mensagem única sobre todos os serviços em falta da cliente. */
export const ALL_SERVICES = '__todos__'

export const AVAILABILITY_SENTENCE = ' Temos alguns horários disponíveis esta semana.'

export interface MessageContext {
  clientName: string
  salonName: string
  serviceName?: string | null
  serviceCategory?: string | null
  daysSince?: number | null
  lastTreatmentOn?: string | null
  dueOn?: string | null
  status?: MaintenanceStatus | null
  mentionAvailability?: boolean
  /** Vários serviços em falta (mensagem única para todos). */
  services?: string[] | null
  /** Dia da marcação (ISO, hora de Lisboa) */
  appointmentDate?: string | null
  /** Hora da marcação ("HH:MM", hora de Lisboa) */
  appointmentTime?: string | null
}

/** Descrição natural do tempo decorrido. */
export function humanizeElapsed(days: number): string {
  if (days <= 0) return 'pouco tempo'
  if (days === 1) return '1 dia'
  if (days < 60) return `cerca de ${days} dias`
  if (days < 365) {
    const months = Math.round(days / 30.44)
    return `cerca de ${months} meses`
  }
  const years = Math.floor(days / 365)
  return years === 1 ? 'mais de um ano' : `mais de ${years} anos`
}

export function chooseTemplateKey(ctx: MessageContext): TemplateKey {
  if (ctx.daysSince === null || ctx.daysSince === undefined || !ctx.lastTreatmentOn) return 'sem_historico'
  if (ctx.services && ctx.services.length > 1) return 'varios_servicos'
  if (ctx.status === 'atrasada') return 'atrasada'
  const cat = ctx.serviceCategory ?? ''
  if (cat in DEFAULT_TEMPLATES && cat !== 'geral' && !(APPOINTMENT_TEMPLATE_KEYS as readonly string[]).includes(cat)) return cat as TemplateKey
  return 'geral'
}

/** "a, b e c" */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`
}

export function renderTemplate(template: string, ctx: MessageContext): string {
  const values: Record<string, string> = {
    nome: firstName(ctx.clientName),
    servico: (ctx.serviceName ?? '').toLowerCase(),
    tempo: ctx.daysSince != null ? humanizeElapsed(ctx.daysSince) : '',
    dias: ctx.daysSince != null ? String(ctx.daysSince) : '',
    data_ultimo: ctx.lastTreatmentOn ? formatDate(ctx.lastTreatmentOn) : '',
    data_prevista: ctx.dueOn ? formatDate(ctx.dueOn) : '',
    salao: ctx.salonName,
    disponibilidade: ctx.mentionAvailability ? AVAILABILITY_SENTENCE : '',
    data_marcacao: ctx.appointmentDate ? formatDateLong(ctx.appointmentDate) : '',
    hora: ctx.appointmentTime ?? '',
    servicos: joinList((ctx.services ?? (ctx.serviceName ? [ctx.serviceName] : [])).map((s) => s.toLowerCase())),
  }
  return template
    .replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? values[key] : match))
    // Sem emojis: em alguns aparelhos (WhatsApp Web no iPad) aparecem como "?".
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ \(\)/g, '')
    .trim()
}

export function generateMessage(
  ctx: MessageContext,
  customTemplates: Partial<Record<TemplateKey, string>> = {},
): { key: TemplateKey; text: string } {
  const key = chooseTemplateKey(ctx)
  const template = customTemplates[key]?.trim() || DEFAULT_TEMPLATES[key]
  return { key, text: renderTemplate(template, ctx) }
}

/** Mensagem de confirmação ou de lembrete de uma marcação. */
export function generateAppointmentMessage(
  kind: AppointmentMessageKind,
  ctx: MessageContext,
  customTemplates: Partial<Record<TemplateKey, string>> = {},
): string {
  const template = customTemplates[kind]?.trim() || DEFAULT_TEMPLATES[kind]
  return renderTemplate(template, ctx)
}

/** Motivo do contacto a registar no histórico. */
export function contactReasonFor(status: MaintenanceStatus | null | undefined): 'manutencao' | 'manutencao_atrasada' | 'recuperacao' {
  if (status === 'atrasada') return 'manutencao_atrasada'
  if (status) return 'manutencao'
  return 'recuperacao'
}
