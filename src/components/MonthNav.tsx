import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, formatMonth } from '@/lib/dates'
import { IconButton } from './ui/Button'

export function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-line bg-white p-1">
      <IconButton label="Mês anterior" className="size-8" onClick={() => onChange(addMonths(month, -1))}><ChevronLeft className="size-4" /></IconButton>
      <span className="min-w-36 inline-block text-center text-sm font-medium first-letter:uppercase">{formatMonth(month)}</span>
      <IconButton label="Mês seguinte" className="size-8" onClick={() => onChange(addMonths(month, 1))}><ChevronRight className="size-4" /></IconButton>
    </div>
  )
}
