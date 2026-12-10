import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const missingConfig: string[] = [
  !url ? 'VITE_SUPABASE_URL' : null,
  !anonKey ? 'VITE_SUPABASE_ANON_KEY' : null,
].filter(Boolean) as string[]

// Proteção: a chave service_role nunca deve chegar ao browser.
function looksLikeServiceRole(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  try {
    const payload = JSON.parse(atob(key.split('.')[1] ?? ''))
    return payload?.role === 'service_role'
  } catch {
    return false
  }
}

export const unsafeKey = !!anonKey && looksLikeServiceRole(anonKey)

export const supabase: SupabaseClient<Database> | null =
  url && anonKey && !unsafeKey
    ? createClient<Database>(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'michelly-hair-auth',
        },
      })
    : null

export function db(): SupabaseClient<Database> {
  if (!supabase) throw new Error('Supabase não configurado')
  return supabase
}

export const PHOTO_BUCKET = 'client-photos'

/** Traduz erros do Supabase/Postgres para mensagens claras em português. */
export function friendlyError(err: unknown): string {
  const e = err as { code?: string; message?: string; status?: number } | null
  const msg = e?.message ?? String(err ?? '')
  switch (e?.code) {
    case '23P01':
      return 'Já existe uma marcação nesse horário. Escolha outro horário.'
    case '23505':
      return 'Já existe um registo com esses dados.'
    case '23503':
      return 'Este registo está associado a outros dados e não pode ser alterado assim.'
    case '23514':
      return 'Alguns dados não são válidos. Verifique os campos preenchidos.'
    case '42501':
      return 'Sem permissão para esta operação. Verifique o consentimento ou a sessão.'
    case 'PGRST301':
    case '28000':
      return 'A sua sessão expirou. Inicie sessão novamente.'
  }
  // Coluna nova ainda não criada no projeto Supabase (falta aplicar uma atualização da base de dados).
  if (e?.code === 'PGRST204' || e?.code === '42703' || /column .* does not exist|Could not find the '.*' column/i.test(msg))
    return 'A base de dados precisa de ser atualizada. Cole o ficheiro mais recente de supabase/atualizacoes/ no SQL Editor do Supabase.'
  if (/Invalid login credentials/i.test(msg)) return 'Email ou palavra-passe incorretos.'
  if (/Email not confirmed/i.test(msg)) return 'O email ainda não foi confirmado.'
  if (/Password should be|weak/i.test(msg)) return 'A palavra-passe é demasiado fraca (mínimo 10 caracteres, com letras e números).'
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Sem ligação à internet. Tente novamente.'
  if (/rate limit/i.test(msg)) return 'Demasiadas tentativas. Aguarde alguns minutos.'
  if (/same.*password|different from the old/i.test(msg)) return 'A nova palavra-passe deve ser diferente da anterior.'
  return msg || 'Ocorreu um erro inesperado.'
}

/** Lê todas as linhas (PostgREST devolve no máximo 1000 por pedido). */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 1000,
): Promise<T[]> {
  const out: T[] = []
  for (let page = 0; ; page++) {
    const { data, error } = await build(page * pageSize, page * pageSize + pageSize - 1)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < pageSize) break
  }
  return out
}
