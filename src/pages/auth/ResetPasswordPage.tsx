import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Form'
import { Button } from '@/components/ui/Button'
import { db, friendlyError } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/components/ui/Toast'
import { PageLoader } from '@/components/ui/misc'

export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return 'Use pelo menos 10 caracteres.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Inclua letras e números.'
  return null
}

export function ResetPasswordPage() {
  const { session, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  if (authLoading) return <PageLoader />

  if (!session) {
    return (
      <AuthLayout title="Link inválido" subtitle="O link de recuperação expirou ou já foi utilizado.">
        <Button className="w-full" onClick={() => navigate('/recuperar-palavra-passe')}>Pedir novo link</Button>
      </AuthLayout>
    )
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const problem = passwordProblem(pw)
    if (problem) return setError(problem)
    if (pw !== pw2) return setError('As palavras-passe não coincidem.')
    setLoading(true)
    const { error } = await db().auth.updateUser({ password: pw })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    toast.success('Palavra-passe atualizada.')
    navigate('/', { replace: true })
  }

  return (
    <AuthLayout title="Nova palavra-passe" subtitle="Mínimo 10 caracteres, com letras e números.">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <Input label="Nova palavra-passe" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <Input label="Repetir palavra-passe" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {error && <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error}</p>}
        <Button type="submit" size="lg" loading={loading} className="w-full">Guardar</Button>
      </form>
    </AuthLayout>
  )
}
