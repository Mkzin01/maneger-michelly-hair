import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Input } from '@/components/ui/Form'
import { Button } from '@/components/ui/Button'
import { db, friendlyError } from '@/lib/supabase'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Indique um email válido.')
    setLoading(true)
    const { error } = await db().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}redefinir-palavra-passe`,
    })
    setLoading(false)
    if (error) setError(friendlyError(error))
    else setSent(true)
  }

  return (
    <AuthLayout title="Recuperar acesso" subtitle="Enviaremos um link para definir uma nova palavra-passe.">
      {sent ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <MailCheck className="size-10 text-success" />
          <p className="text-[15px] text-ink-soft">Se o email estiver registado, receberá em breve uma mensagem com o link de recuperação.</p>
          <Link to="/entrar" className="mt-4 text-sm font-medium text-rose-700">Voltar ao início de sessão</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <Input label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error}</p>}
          <Button type="submit" size="lg" loading={loading} className="w-full">Enviar link</Button>
          <Link to="/entrar" className="text-center text-sm text-ink-soft">Voltar</Link>
        </form>
      )}
    </AuthLayout>
  )
}
