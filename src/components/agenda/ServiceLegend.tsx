import type { Appointment } from '@/lib/types'
import { cn } from '@/lib/cn'
import { useLegend } from './serviceColors'

/** Legenda das cores dos serviços que aparecem no período visível. */
export function ServiceLegend({ items, className }: { items: Pick<Appointment, 'service_id' | 'status'>[]; className?: string }) {
  const legend = useLegend(items)
  if (legend.length === 0) return null
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-[12px] text-ink-soft', className)} aria-label="Cores dos serviços">
      {legend.map((c) => (
        <li key={c.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: c.strong }} />
          {c.label}
        </li>
      ))}
    </ul>
  )
}
