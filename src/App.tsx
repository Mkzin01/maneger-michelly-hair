import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/lib/auth'
import { db, friendlyError, supabase } from '@/lib/supabase'
import { PageLoader } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { AppShell } from '@/components/layout/AppShell'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { QuickActionsProvider } from '@/components/QuickActions'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { SetupRequired } from '@/pages/SetupRequired'

const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const ClientsPage = lazy(() => import('@/pages/ClientsPage'))
const ClientDetailPage = lazy(() => import('@/pages/ClientDetailPage'))
const AgendaPage = lazy(() => import('@/pages/AgendaPage'))
const TreatmentsPage = lazy(() => import('@/pages/TreatmentsPage'))
const TreatmentFormPage = lazy(() => import('@/pages/TreatmentFormPage'))
const PastTreatmentsPage = lazy(() => import('@/pages/PastTreatmentsPage'))
const ProductsPage = lazy(() => import('@/pages/ProductsPage'))
const FinancePage = lazy(() => import('@/pages/FinancePage'))
const MaintenancePage = lazy(() => import('@/pages/MaintenancePage'))
const RecoveryPage = lazy(() => import('@/pages/RecoveryPage'))
const PhotosPage = lazy(() => import('@/pages/PhotosPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))
const SalonModePage = lazy(() => import('@/pages/SalonModePage'))

/** Garante o perfil e o catálogo inicial na primeira sessão. */
function Bootstrap({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')
  const run = () => {
    setState('loading')
    db()
      .rpc('bootstrap_account')
      .then(({ error }) => {
        if (error) setState(friendlyError(error))
        else {
          qc.invalidateQueries()
          setState('ready')
        }
      })
  }
  useEffect(run, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (state === 'loading') return <PageLoader label="A preparar a sua conta…" />
  if (state !== 'ready')
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-ink-soft">{state}</p>
        <Button onClick={run}>Tentar novamente</Button>
      </div>
    )
  return <>{children}</>
}

function Protected() {
  const { session, loading, recovering } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (!session) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  if (recovering) return <Navigate to="/redefinir-palavra-passe" replace />
  return (
    <Bootstrap>
      <QuickActionsProvider>
        <Outlet />
      </QuickActionsProvider>
    </Bootstrap>
  )
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (session) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />
  return <>{children}</>
}

export default function App() {
  const qc = useQueryClient()
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') qc.clear() // não deixar dados de clientes em memória
    })
    return () => data.subscription.unsubscribe()
  }, [qc])

  if (!supabase) return <SetupRequired />

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/entrar" element={<PublicOnly><LoginPage /></PublicOnly>} />
        <Route path="/recuperar-palavra-passe" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
        <Route path="/redefinir-palavra-passe" element={<ResetPasswordPage />} />
        <Route element={<Protected />}>
          {/* Modo salão (iPad): ecrã inteiro, sem menu */}
          <Route path="salao" element={<ErrorBoundary resetKey="salao"><SalonModePage /></ErrorBoundary>} />
          <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="clientes" element={<ClientsPage />} />
          <Route path="clientes/:id" element={<ClientDetailPage />} />
          <Route path="agenda" element={<AgendaPage />} />
          <Route path="atendimentos" element={<TreatmentsPage />} />
          <Route path="atendimentos/novo" element={<TreatmentFormPage />} />
          <Route path="atendimentos/ja-feitos" element={<PastTreatmentsPage />} />
          <Route path="atendimentos/:id/editar" element={<TreatmentFormPage />} />
          <Route path="produtos" element={<ProductsPage />} />
          <Route path="financeiro" element={<FinancePage />} />
          <Route path="manutencao" element={<MaintenancePage />} />
          <Route path="recuperacao" element={<RecoveryPage />} />
          <Route path="fotografias" element={<PhotosPage />} />
          <Route path="definicoes" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
