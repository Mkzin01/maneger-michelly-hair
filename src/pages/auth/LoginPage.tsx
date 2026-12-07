import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Mail } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Form'
import { Button } from '@/components/ui/Button'
import { db, friendlyError } from '@/lib/supabase'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password) return setError('Indique o email e a palavra-passe.')
    setLoading(true)
    const { error } = await db().auth.signInWithPassword({ email: email.trim(), password })
    setLoading(false)
    if (error) setError(friendlyError(error))
  }

  return (
    <AuthLayout title="Bem-vinda" subtitle="Inicie sessão para gerir o salão.">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <Input label="Email" type="email" autoComplete="username" inputMode="email" leading={<Mail className="size-4" />} value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Palavra-passe" type="password" autoComplete="current-password" leading={<Lock className="size-4" />} value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error}</p>}
        <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">Entrar</Button>
        <Link to="/recuperar-palavra-passe" className="mt-1 text-center text-sm text-ink-soft underline-offset-4 hover:underline">
          Esqueceu-se da palavra-passe?
        </Link>
      </form>
    </AuthLayout>
  )
}
