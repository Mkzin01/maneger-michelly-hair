import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BellRing, CalendarDays, Camera, ChartNoAxesCombined, ChevronLeft, HeartHandshake, House, LogOut, Menu, Package,
  Plus, Scissors, Search, Settings, Users, X,
} from 'lucide-react'
import { useQuickActions } from '@/components/quickActionsContext'
import { useMaintenanceRows } from '@/hooks/useMaintenance'
import { useProducts } from '@/data/hooks'
import { stockLevel } from '@/domain/stock'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/cn'
import { Logo } from './Logo'
import { ErrorBoundary } from '@/components/ErrorBoundary'

const NAV = [
  { to: '/', label: 'Início', icon: House, end: true },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/atendimentos', label: 'Atendimentos', icon: Scissors },
  { to: '/manutencao', label: 'Manutenção', icon: BellRing, badge: 'maintenance' as const },
  { to: '/recuperacao', label: 'Recuperação', icon: HeartHandshake },
  { to: '/produtos', label: 'Produtos e stock', icon: Package, badge: 'stock' as const },
  { to: '/financeiro', label: 'Financeiro', icon: ChartNoAxesCombined },
  { to: '/fotografias', label: 'Fotografias', icon: Camera },
  { to: '/definicoes', label: 'Definições', icon: Settings },
]

const MOBILE_TABS = [
  { to: '/', label: 'Início', icon: House, end: true },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  null, // botão central +
  { to: '/manutencao', label: 'Contactar', icon: BellRing, badge: 'maintenance' as const },
  { to: '/clientes', label: 'Clientes', icon: Users },
]

function useBadges() {
  const { rows } = useMaintenanceRows()
  const { data: products = [] } = useProducts()
  return {
    maintenance: rows.filter((r) => r.needsContact && !r.contactedThisCycle).length,
    stock: products.filter((p) => p.active && stockLevel(p) !== 'ok').length,
  }
}

/** Páginas interiores (ex.: /clientes/123) mostram "Voltar" no cabeçalho do telemóvel. */
function parentPath(pathname: string): string | null {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length < 2) return null
  return '/' + parts[0]
}

export function AppShell() {
  const qa = useQuickActions()
  const navigate = useNavigate()
  const badges = useBadges()
  const [drawer, setDrawer] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setDrawer(false)
  }, [location.pathname])
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        qa.openSearch()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [qa])

  const logout = () => supabase?.auth.signOut()
  const parent = parentPath(location.pathname)
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(parent ?? '/')
  }

  const sidebar = (
    <nav className="flex h-full flex-col" aria-label="Navegação principal">
      <div className="px-6 pt-8 pb-7"><Logo className="w-36" /></div>
      <button
        onClick={qa.openSearch}
        className="mx-4 mb-4 flex h-11 items-center gap-2.5 rounded-2xl border border-line bg-white px-3.5 text-sm text-ink-faint transition-colors hover:border-ink-faint"
      >
        <Search className="size-4" /> Pesquisar
        <kbd className="ml-auto rounded-md bg-sand px-1.5 py-0.5 text-[11px] font-medium">⌘K</kbd>
      </button>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV.map(({ to, label, icon: Icon, end, badge }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[17px] transition-colors active:bg-white lg:min-h-0 lg:text-[15px]',
                  isActive ? 'bg-white font-medium text-ink shadow-soft' : 'text-ink-soft hover:bg-white/60 hover:text-ink',
                )
              }
            >
              <Icon className="size-[18px]" strokeWidth={1.75} />
              {label}
              {badge && badges[badge] > 0 && (
                <span className="tabular ml-auto rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-semibold text-white">{badges[badge]}</span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button onClick={logout} className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[17px] text-ink-soft hover:bg-white/60 hover:text-ink active:bg-white lg:min-h-0 lg:text-[15px]">
          <LogOut className="size-[18px]" strokeWidth={1.75} /> Terminar sessão
        </button>
      </div>
    </nav>
  )

  return (
    <div className="min-h-dvh lg:flex">
      {/* Barra lateral (computador) */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 border-r border-line/70 bg-sand/60 lg:block">{sidebar}</aside>

      {/* Gaveta (telemóvel) */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/30" onClick={() => setDrawer(false)} />
          <aside className="pt-safe absolute inset-y-0 left-0 w-[84%] max-w-xs animate-slide-in-left bg-ivory shadow-lift">
            <button onClick={() => setDrawer(false)} className="absolute top-[max(1.5rem,env(safe-area-inset-top))] right-3 flex size-11 items-center justify-center rounded-full text-ink-faint active:bg-sand" aria-label="Fechar menu">
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        {/* Cabeçalho (telemóvel) */}
        <header className="pt-safe sticky top-0 z-30 border-b border-ink/[0.06] bg-ivory/80 backdrop-blur-xl backdrop-saturate-150 lg:hidden">
          <div className="relative flex h-12 items-center justify-between px-1.5">
            {parent ? (
              <button onClick={goBack} className="flex h-11 items-center gap-0.5 rounded-full pr-3 pl-1 text-[17px] text-rose-700 active:opacity-50" aria-label="Voltar">
                <ChevronLeft className="size-7" strokeWidth={2.2} />
                Voltar
              </button>
            ) : (
              <button onClick={() => setDrawer(true)} className="flex size-11 items-center justify-center rounded-full text-ink active:bg-sand" aria-label="Abrir menu">
                <Menu className="size-[22px]" strokeWidth={1.9} />
              </button>
            )}
            <span className="pointer-events-none absolute left-1/2 -translate-x-1/2"><Logo variant="mark" className="h-7" /></span>
            <button onClick={qa.openSearch} className="flex size-11 items-center justify-center rounded-full text-ink active:bg-sand" aria-label="Pesquisar">
              <Search className="size-[22px]" strokeWidth={1.9} />
            </button>
          </div>
        </header>

        <main className="px-safe mx-auto w-full max-w-6xl pt-4 pb-[calc(env(safe-area-inset-bottom)+6.5rem)] sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
          <ErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      {/* Botão de atalhos (computador) */}
      <button
        onClick={qa.openMenu}
        className="fixed right-8 bottom-8 z-30 hidden size-14 items-center justify-center rounded-full bg-ink text-ivory shadow-lift transition-transform hover:scale-105 active:scale-95 lg:flex"
        aria-label="Atalhos"
      >
        <Plus className="size-6" />
      </button>

      {/* Barra de navegação inferior (telemóvel) */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-ink/[0.07] bg-ivory/80 backdrop-blur-xl backdrop-saturate-150 lg:hidden" aria-label="Navegação">
        <ul className="mx-auto grid h-[56px] max-w-md grid-cols-5 items-stretch">
          {MOBILE_TABS.map((tab, i) =>
            tab ? (
              <li key={tab.to}>
                <NavLink
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) => cn('relative flex h-full flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium tracking-normal active:opacity-50', isActive ? 'text-ink' : 'text-ink-faint')}
                >
                  {({ isActive }) => (
                    <>
                      <tab.icon className="size-[25px]" strokeWidth={isActive ? 2.1 : 1.6} />
                      {tab.label}
                      {tab.badge && badges[tab.badge] > 0 && (
                        <span className="tabular absolute top-1 left-1/2 ml-1.5 min-w-[18px] rounded-full bg-rose-500 px-1 text-center text-[11px] leading-[18px] font-semibold text-white">{badges[tab.badge]}</span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ) : (
              <li key={`plus-${i}`} className="flex items-center justify-center">
                <button onClick={qa.openMenu} className="flex size-12 items-center justify-center rounded-full bg-ink text-ivory shadow-soft transition-transform active:scale-90" aria-label="Atalhos">
                  <Plus className="size-6" strokeWidth={2.2} />
                </button>
              </li>
            ),
          )}
        </ul>
      </nav>
    </div>
  )
}
