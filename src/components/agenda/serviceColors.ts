import { useCallback, useMemo } from 'react'
import { useServices } from '@/data/hooks'
import type { Appointment } from '@/lib/types'

/**
 * Cor de cada tipo de serviço na agenda (como as cores de evento da agenda do Google).
 * `strong` leva texto branco (contraste ≥ 4,5:1); `soft` é o fundo claro, com texto escuro.
 */
export interface ServiceColor { strong: string; soft: string; label: string }

export const SERVICE_COLORS: Record<string, ServiceColor> = {
  retoque_raiz: { strong: '#9b3b5a', soft: '#f6e1e8', label: 'Retoque de raiz' },
  coloracao: { strong: '#76468c', soft: '#eee3f4', label: 'Coloração' },
  madeixas: { strong: '#9c6216', soft: '#f8ecd6', label: 'Madeixas' },
  balayage: { strong: '#a2512f', soft: '#f7e4da', label: 'Balayage' },
  alisamento: { strong: '#2c7671', soft: '#dcefed', label: 'Alisamento' },
  hidratacao: { strong: '#3b679e', soft: '#e1eaf6', label: 'Hidratação' },
  tratamento: { strong: '#58743a', soft: '#e7efdb', label: 'Tratamento' },
  corte: { strong: '#4a5563', soft: '#e7e9ed', label: 'Corte' },
  penteado: { strong: '#ad4469', soft: '#f9e2ea', label: 'Penteado' },
  outro: { strong: '#85705a', soft: '#efe8de', label: 'Outro' },
}

export const colorForCategory = (category: string | null | undefined): ServiceColor =>
  SERVICE_COLORS[category ?? 'outro'] ?? SERVICE_COLORS.outro

/** Marcações já feitas ou desmarcadas ficam em tom claro; as que vêm aí ficam com a cor cheia. */
export const isFaded = (status: string) => status === 'completed' || status === 'cancelled' || status === 'no_show'

/** Devolve a cor de uma marcação a partir da categoria do serviço. */
export function useAppointmentColor() {
  const { data: services = [] } = useServices()
  const byId = useMemo(() => new Map(services.map((s) => [s.id, s.category])), [services])
  return useCallback((a: Pick<Appointment, 'service_id'>) => colorForCategory(a.service_id ? byId.get(a.service_id) : null), [byId])
}

/** Categorias presentes numa lista de marcações (para a legenda), pela ordem da tabela de cores. */
export function useLegend(items: Pick<Appointment, 'service_id' | 'status'>[]) {
  const { data: services = [] } = useServices()
  return useMemo(() => {
    const byId = new Map(services.map((s) => [s.id, s.category]))
    const used = new Set(items.filter((a) => a.status !== 'cancelled').map((a) => (a.service_id && byId.get(a.service_id)) || 'outro'))
    return Object.keys(SERVICE_COLORS).filter((k) => used.has(k)).map((k) => SERVICE_COLORS[k])
  }, [items, services])
}
