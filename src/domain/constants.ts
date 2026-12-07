export const SERVICE_CATEGORIES = {
  retoque_raiz: 'Retoque de raiz',
  coloracao: 'Coloração',
  madeixas: 'Madeixas',
  balayage: 'Balayage',
  alisamento: 'Alisamento',
  hidratacao: 'Hidratação',
  tratamento: 'Tratamento capilar',
  corte: 'Corte',
  penteado: 'Escova / Penteado',
  outro: 'Outro',
} as const
export type ServiceCategory = keyof typeof SERVICE_CATEGORIES

export const APPOINTMENT_STATUS = {
  scheduled: { label: 'Marcada', tone: 'neutral' },
  confirmed: { label: 'Confirmada', tone: 'info' },
  completed: { label: 'Concluída', tone: 'success' },
  cancelled: { label: 'Cancelada', tone: 'muted' },
  no_show: { label: 'Falta', tone: 'danger' },
} as const
export type AppointmentStatus = keyof typeof APPOINTMENT_STATUS
export const ACTIVE_APPOINTMENT_STATUSES: AppointmentStatus[] = ['scheduled', 'confirmed']

export const CONTACT_STATUS = {
  por_contactar: { label: 'Por contactar', tone: 'neutral' },
  contactada: { label: 'Contactada', tone: 'info' },
  respondeu: { label: 'Respondeu', tone: 'accent' },
  marcou: { label: 'Marcou atendimento', tone: 'success' },
  sem_interesse: { label: 'Sem interesse', tone: 'muted' },
} as const
export type ContactStatus = keyof typeof CONTACT_STATUS

export const CONTACT_REASON = {
  manutencao: 'Manutenção',
  manutencao_atrasada: 'Manutenção atrasada',
  recuperacao: 'Recuperação de cliente',
  aniversario: 'Aniversário',
  confirmacao: 'Confirmação de marcação',
  outro: 'Outro',
} as const
export type ContactReason = keyof typeof CONTACT_REASON

export const CONTACT_CHANNEL = {
  whatsapp: 'WhatsApp',
  telefone: 'Telefone',
  sms: 'SMS',
  instagram: 'Instagram',
  email: 'Email',
  presencial: 'Presencial',
  outro: 'Outro',
} as const
export type ContactChannel = keyof typeof CONTACT_CHANNEL

export const PAYMENT_METHOD = {
  numerario: 'Numerário',
  mbway: 'MB WAY',
  multibanco: 'Multibanco',
  transferencia: 'Transferência',
  outro: 'Outro',
} as const
export type PaymentMethod = keyof typeof PAYMENT_METHOD

export const EXPENSE_CATEGORY = {
  produtos: 'Produtos',
  materiais: 'Materiais',
  renda: 'Renda',
  publicidade: 'Publicidade',
  outros: 'Outros custos operacionais',
} as const
export type ExpenseCategory = keyof typeof EXPENSE_CATEGORY

export const PHOTO_KIND = { antes: 'Antes', depois: 'Depois', outra: 'Outra' } as const
export type PhotoKind = keyof typeof PHOTO_KIND

export const PRODUCT_UNITS = { ml: 'Mililitros (ml)', g: 'Gramas (g)', un: 'Unidades' } as const
export type ProductUnit = keyof typeof PRODUCT_UNITS
