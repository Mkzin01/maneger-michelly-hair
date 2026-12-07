import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Package, Search, Scissors, User } from 'lucide-react'
import { useClients, useProducts, useTreatments } from '@/data/hooks'
import { normalizeSearch } from '@/lib/format'
import { formatPhone } from '@/lib/phone'
import { formatDate } from '@/lib/dates'
import { Avatar } from './ui/misc'
import { cn } from '@/lib/cn'

interface Result { id: string; kind: 'cliente' | 'produto' | 'atendimento'; title: string; subtitle?: string; to: string; name?: string }

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { data: clients = [] } = useClients()
  const { data: products = [] } = useProducts()
  const { data: treatments = [] } = useTreatments()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  const results = useMemo<Result[]>(() => {
    const term = normalizeSearch(q)
    if (!term) return []
    const digits = q.replace(/\D/g, '')
    const clientName = new Map(clients.map((c) => [c.id, c.full_name]))
    const out: Result[] = []
    for (const c of clients) {
      if (c.anonymized_at) continue
      if (normalizeSearch(c.full_name).includes(term) || (digits.length >= 3 && (c.phone ?? '').includes(digits)) || normalizeSearch(c.instagram ?? '').includes(term)) {
        out.push({ id: c.id, kind: 'cliente', title: c.full_name, subtitle: [formatPhone(c.phone), c.archived_at ? 'Arquivada' : null].filter((x) => x && x !== '—').join(' · '), to: `/clientes/${c.id}`, name: c.full_name })
      }
    }
    for (const p of products) {
      if (normalizeSearch(`${p.name} ${p.brand ?? ''} ${p.category ?? ''}`).includes(term)) {
        out.push({ id: p.id, kind: 'produto', title: p.name, subtitle: p.brand ?? undefined, to: `/produtos?p=${p.id}` })
      }
    }
    for (const t of treatments.slice(0, 500)) {
      if (normalizeSearch(`${t.service_name} ${t.color_formula ?? ''}`).includes(term)) {
        out.push({ id: t.id, kind: 'atendimento', title: `${t.service_name} · ${clientName.get(t.client_id) ?? ''}`, subtitle: formatDate(t.performed_on), to: `/clientes/${t.client_id}?tab=historico` })
      }
    }
    return out.slice(0, 20)
  }, [q, clients, products, treatments])

  useEffect(() => {
    setActive(0)
  }, [q])

  if (!open) return null

  const go = (r: Result) => {
    onClose()
    navigate(r.to)
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Pesquisa global">
      <div className="absolute inset-0 animate-fade-in bg-ink/30 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex h-fit max-h-[80dvh] w-full max-w-xl animate-scale-in flex-col overflow-hidden rounded-3xl bg-ivory shadow-lift">
        <div className="flex items-center gap-3 border-b border-line/70 px-5">
          <Search className="size-5 text-ink-faint" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
              if (e.key === 'Enter' && results[active]) go(results[active])
            }}
            placeholder="Pesquisar clientes, produtos, serviços…"
            className="h-16 flex-1 bg-transparent text-[17px] outline-none placeholder:text-ink-faint"
            aria-label="Pesquisar"
          />
          <button onClick={onClose} className="text-sm text-ink-faint hover:text-ink">Fechar</button>
        </div>
        <div className="overflow-y-auto p-2">
          {q && results.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-faint">Sem resultados para “{q}”.</p>}
          {!q && <p className="px-4 py-6 text-center text-sm text-ink-faint">Escreva um nome, telefone, produto ou fórmula.</p>}
          {results.map((r, i) => (
            <button
              key={`${r.kind}-${r.id}`}
              onClick={() => go(r)}
              onMouseEnter={() => setActive(i)}
              className={cn('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left', i === active && 'bg-white shadow-soft')}
            >
              {r.kind === 'cliente' ? (
                <Avatar name={r.name!} size="sm" />
              ) : (
                <span className="flex size-8 items-center justify-center rounded-full bg-sand text-ink-faint">
                  {r.kind === 'produto' ? <Package className="size-4" /> : <Scissors className="size-4" />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{r.title}</span>
                {r.subtitle && <span className="block truncate text-xs text-ink-faint">{r.subtitle}</span>}
              </span>
              <span className="text-[11px] tracking-wide text-ink-faint uppercase">{r.kind === 'cliente' ? <User className="size-3.5" /> : r.kind}</span>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
