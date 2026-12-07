import { AuthLayout } from './auth/AuthLayout'
import { missingConfig, unsafeKey } from '@/lib/supabase'

export function SetupRequired() {
  return (
    <AuthLayout title="Configuração em falta" subtitle="A aplicação ainda não está ligada ao Supabase.">
      <div className="space-y-4 rounded-3xl border border-line bg-white p-5 text-sm leading-relaxed text-ink-soft">
        {unsafeKey ? (
          <p className="text-danger">
            A chave configurada em <code>VITE_SUPABASE_ANON_KEY</code> é uma chave <strong>service_role/secret</strong>. Por segurança, a aplicação
            recusa-se a utilizá-la. Substitua-a pela chave pública (anon/publishable).
          </p>
        ) : (
          <>
            <p>Defina as seguintes variáveis de ambiente (ficheiro <code>.env.local</code> ou nas definições do projeto na Vercel):</p>
            <ul className="list-inside list-disc font-mono text-[13px] text-ink">
              {missingConfig.map((k) => <li key={k}>{k}</li>)}
            </ul>
          </>
        )}
        <p>Consulte o ficheiro README.md para os passos completos.</p>
      </div>
    </AuthLayout>
  )
}
