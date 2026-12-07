import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BellRing, CalendarDays, Camera, ChartNoAxesCombined, HeartHandshake, House, LogOut, Menu, Package,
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

export function AppShell() {
  const qa = useQuickActions()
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

  const sidebar = (
    <nav className="flex h-full flex-col" aria-label="Navegação principal">
      <div className="px-6 pt-7 pb-6"><Logo /></div>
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
                  'flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[15px] transition-colors',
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
      <div className="p-3">
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[15px] text-ink-soft hover:bg-white/60 hover:text-ink">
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
          <aside className="pt-safe absolute inset-y-0 left-0 w-[82%] max-w-xs animate-slide-up bg-ivory shadow-lift">
            <button onClick={() => setDrawer(false)} className="absolute top-[max(1.25rem,env(safe-area-inset-top))] right-3 rounded-full p-2 text-ink-faint" aria-label="Fechar menu">
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        {/* Cabeçalho (telemóvel) */}
        <header className="pt-safe sticky top-0 z-30 border-b border-line/50 bg-ivory/85 backdrop-blur-xl lg:hidden">
          <div className="flex h-14 items-center justify-between px-3">
            <button onClick={() => setDrawer(true)} className="rounded-full p-2.5 text-ink-soft" aria-label="Abrir menu">
              <Menu className="size-5" />
            </button>
            <Logo compact />
            <button onClick={qa.openSearch} className="rounded-full p-2.5 text-ink-soft" aria-label="Pesquisar">
              <Search className="size-5" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-32 sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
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
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line/60 bg-ivory/90 backdrop-blur-xl lg:hidden" aria-label="Navegação">
        <ul className="mx-auto grid h-16 max-w-md grid-cols-5 items-center">
          {MOBILE_TABS.map((tab, i) =>
            tab ? (
              <li key={tab.to}>
                <NavLink
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) => cn('relative flex flex-col items-center gap-1 py-1 text-[11px] font-medium', isActive ? 'text-ink' : 'text-ink-faint')}
                >
                  {({ isActive }) => (
                    <>
                      <tab.icon className="size-[22px]" strokeWidth={isActive ? 2 : 1.6} />
                      {tab.label}
                      {tab.badge && badges[tab.badge] > 0 && (
                        <span className="tabular absolute -top-0.5 left-1/2 ml-2 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] leading-4 font-semibold text-white">{badges[tab.badge]}</span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ) : (
              <li key={`plus-${i}`} className="flex justify-center">
                <button onClick={qa.openMenu} className="-mt-5 flex size-14 items-center justify-center rounded-full bg-ink text-ivory shadow-lift active:scale-95" aria-label="Atalhos">
                  <Plus className="size-6" />
                </button>
              </li>
            ),
          )}
        </ul>
      </nav>
    </div>
  )
}
