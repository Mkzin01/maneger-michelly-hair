import { useMemo, useRef, useState } from 'react'
import { Check, Search, UserPlus, X } from 'lucide-react'
import { useClients } from '@/data/hooks'
import { normalizeSearch } from '@/lib/format'
import { formatPhone } from '@/lib/phone'
import { Avatar } from './ui/misc'
import { Field } from './ui/Form'
import { cn } from '@/lib/cn'

export function ClientPicker({
  value,
  onChange,
  label = 'Cliente',
  error,
  onCreateNew,
  disabled,
}: {
  value: string | null
  onChange: (id: string | null) => void
  label?: string
  error?: string | null
  onCreateNew?: (name: string) => void
  disabled?: boolean
}) {
  const { data: clients = [] } = useClients()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const selected = clients.find((c) => c.id === value) ?? null

  const results = useMemo(() => {
    const q = normalizeSearch(query)
    const active = clients.filter((c) => !c.archived_at && !c.anonymized_at)
    if (!q) return active.slice(0, 30)
    const digits = query.replace(/\D/g, '')
    return active
      .filter((c) => normalizeSearch(c.full_name).includes(q) || (digits.length >= 3 && (c.phone ?? '').includes(digits)) || normalizeSearch(c.instagram ?? '').includes(q))
      .slice(0, 30)
  }, [clients, query])

  if (selected) {
    return (
      <Field label={label} required error={error}>
        <div className="flex h-14 items-center gap-3 rounded-2xl border border-line bg-white pr-2 pl-3">
          <Avatar name={selected.full_name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium">{selected.full_name}</p>
            {selected.phone && <p className="text-xs text-ink-faint">{formatPhone(selected.phone)}</p>}
          </div>
          {!disabled && (
            <button type="button" onClick={() => { onChange(null); setTimeout(() => inputRef.current?.focus(), 0) }} className="rounded-full p-2 text-ink-faint hover:bg-sand" aria-label="Alterar cliente">
              <X className="size-4" />
            </button>
          )}
        </div>
      </Field>
    )
  }

  return (
    <Field label={label} required error={error}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-6 left-4 size-4 -translate-y-1/2 text-ink-faint" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Pesquisar por nome ou telefone…"
          aria-invalid={!!error || undefined}
          className="h-12 w-full rounded-2xl border border-line bg-white pr-4 pl-10 placeholder:text-ink-faint/80 focus:border-rose-500 focus:ring-4 focus:ring-rose-100 focus:outline-none aria-[invalid=true]:border-danger"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
        />
        {open && (
          <div className="z-30 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-line bg-white p-1.5 shadow-lift max-md:max-h-[min(18rem,45dvh)] max-md:shadow-soft md:absolute md:inset-x-0 md:top-full" role="listbox">
            {results.map((c) => (
              <button
                key={c.id}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(c.id); setQuery(''); setOpen(false) }}
                className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-sand"
              >
                <Avatar name={c.full_name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{c.full_name}</span>
                  {c.phone && <span className="block text-xs text-ink-faint">{formatPhone(c.phone)}</span>}
                </span>
                <Check className={cn('size-4 text-success', value !== c.id && 'invisible')} />
              </button>
            ))}
            {results.length === 0 && <p className="px-3 py-3 text-sm text-ink-faint">Nenhuma cliente encontrada.</p>}
            {onCreateNew && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onCreateNew(query); setOpen(false) }}
                className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-line/70 px-3 py-2.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                <UserPlus className="size-4" /> Nova cliente{query ? `: “${query}”` : ''}
              </button>
            )}
          </div>
        )}
      </div>
    </Field>
  )
}
