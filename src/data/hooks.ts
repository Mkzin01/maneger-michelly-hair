import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { db, fetchAll, friendlyError, PHOTO_BUCKET } from '@/lib/supabase'
import { useToast } from '@/components/ui/Toast'
import type {
  Appointment, Client, ClientPhoto, ConsentRecord, ContactRecord, Expense, Insert, MaintenanceReminder,
  Payment, Product, Profile, ServiceWithRule, Treatment, TreatmentProduct, Update,
} from '@/lib/types'
import { todayISO } from '@/lib/dates'

// ---------------------------------------------------------------------------
// Chaves de cache
// ---------------------------------------------------------------------------
export const keys = {
  profile: ['profile'] as const,
  services: ['services'] as const,
  clients: ['clients'] as const,
  products: ['products'] as const,
  reminders: ['reminders'] as const,
  contacts: ['contacts'] as const,
  treatments: ['treatments'] as const,
  treatment: (id: string) => ['treatment', id] as const,
  payments: ['payments'] as const,
  expenses: ['expenses'] as const,
  appointments: ['appointments'] as const,
  photos: ['photos'] as const,
  consents: (clientId: string) => ['consents', clientId] as const,
}

// ---------------------------------------------------------------------------
// Leituras
// ---------------------------------------------------------------------------
export function useProfile() {
  return useQuery({
    queryKey: keys.profile,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await db().from('profiles').select('*').maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useServices() {
  return useQuery({
    queryKey: keys.services,
    queryFn: async (): Promise<ServiceWithRule[]> => {
      const { data, error } = await db()
        .from('services')
        .select('*, rule:service_maintenance_rules(*)')
        .order('sort_order')
        .order('name')
      if (error) throw error
      return (data ?? []).map((s) => {
        const rule = Array.isArray(s.rule) ? (s.rule[0] ?? null) : (s.rule ?? null)
        return { ...s, rule } as ServiceWithRule
      })
    },
  })
}

export function useClients() {
  return useQuery({
    queryKey: keys.clients,
    queryFn: () => fetchAll<Client>((from, to) => db().from('clients').select('*').order('full_name').range(from, to)),
  })
}

export function useProducts() {
  return useQuery({
    queryKey: keys.products,
    queryFn: () => fetchAll<Product>((from, to) => db().from('products').select('*').order('name').range(from, to)),
  })
}

export function useReminders() {
  return useQuery({
    queryKey: keys.reminders,
    queryFn: () => fetchAll<MaintenanceReminder>((from, to) => db().from('maintenance_reminders').select('*').range(from, to)),
  })
}

export function useContacts() {
  return useQuery({
    queryKey: keys.contacts,
    queryFn: () =>
      fetchAll<ContactRecord>((from, to) =>
        db().from('contact_history').select('*').order('created_at', { ascending: false }).range(from, to),
      ),
  })
}

export function useTreatments() {
  return useQuery({
    queryKey: keys.treatments,
    queryFn: () =>
      fetchAll<Treatment>((from, to) =>
        db().from('treatments').select('*').order('performed_on', { ascending: false }).order('created_at', { ascending: false }).range(from, to),
      ),
  })
}

export type TreatmentFull = Treatment & { products: TreatmentProduct[] }

export function useTreatment(id: string | undefined) {
  return useQuery({
    queryKey: keys.treatment(id ?? ''),
    enabled: !!id,
    queryFn: async (): Promise<TreatmentFull> => {
      const { data, error } = await db().from('treatments').select('*, products:treatment_products(*)').eq('id', id!).single()
      if (error) throw error
      return data as TreatmentFull
    },
  })
}

export function useTreatmentProducts() {
  return useQuery({
    queryKey: ['treatment_products'],
    queryFn: () => fetchAll<TreatmentProduct>((from, to) => db().from('treatment_products').select('*').range(from, to)),
  })
}

export function usePayments() {
  return useQuery({
    queryKey: keys.payments,
    queryFn: () =>
      fetchAll<Payment>((from, to) => db().from('payments').select('*').order('paid_on', { ascending: false }).order('created_at', { ascending: false }).range(from, to)),
  })
}

export function useExpenses() {
  return useQuery({
    queryKey: keys.expenses,
    queryFn: () =>
      fetchAll<Expense>((from, to) => db().from('expenses').select('*').order('spent_on', { ascending: false }).order('created_at', { ascending: false }).range(from, to)),
  })
}

/** refetchInterval: atualização periódica (ex.: modo salão no iPad, partilhado com o telemóvel). */
export function useAppointments(options: { refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: keys.appointments,
    refetchInterval: options.refetchInterval,
    refetchIntervalInBackground: false,
    queryFn: () =>
      fetchAll<Appointment>((from, to) => db().from('appointments').select('*').order('starts_at').range(from, to)),
  })
}

export function usePhotos() {
  return useQuery({
    queryKey: keys.photos,
    queryFn: () =>
      fetchAll<ClientPhoto>((from, to) =>
        db().from('client_photos').select('*').order('taken_on', { ascending: false }).order('created_at', { ascending: false }).range(from, to),
      ),
  })
}

export function useConsents(clientId: string) {
  return useQuery({
    queryKey: keys.consents(clientId),
    queryFn: async (): Promise<ConsentRecord[]> => {
      const { data, error } = await db().from('consent_records').select('*').eq('client_id', clientId).order('recorded_at', { ascending: false })
      if (error) throw error
      return data ?? []
    },
  })
}

/** URLs temporárias (assinadas) para fotografias privadas — válidas por 1 hora. */
export function useSignedUrls(paths: string[]) {
  const sorted = [...paths].sort()
  return useQuery({
    queryKey: ['signed-urls', sorted],
    enabled: sorted.length > 0,
    staleTime: 50 * 60 * 1000,
    gcTime: 55 * 60 * 1000,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await db().storage.from(PHOTO_BUCKET).createSignedUrls(sorted, 3600)
      if (error) throw error
      const out: Record<string, string> = {}
      for (const item of data ?? []) if (item.signedUrl && item.path) out[item.path] = item.signedUrl
      return out
    },
  })
}

// ---------------------------------------------------------------------------
// Escritas
// ---------------------------------------------------------------------------
function useMutate<TVars, TResult>(
  fn: (vars: TVars) => Promise<TResult>,
  invalidate: QueryKey[],
  successMessage?: string | ((r: TResult, v: TVars) => string | undefined),
) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result, vars) => {
      for (const k of invalidate) qc.invalidateQueries({ queryKey: k })
      const msg = typeof successMessage === 'function' ? successMessage(result, vars) : successMessage
      if (msg) toast.success(msg)
    },
    onError: (err) => toast.error(friendlyError(err)),
  })
}

async function must<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p
  if (error) throw error
  return data
}

/** A coluna `nif` só existe depois da atualização SQL de 20/12/2026; até lá o NIF vai nas observações. */
export function useHasNifColumn() {
  return useQuery({
    queryKey: ['schema', 'clients.nif'],
    queryFn: async () => {
      const { error } = await db().from('clients').select('nif').limit(0)
      if (!error) return true
      if ((error as { code?: string }).code === '42703') return false
      throw error
    },
    staleTime: Infinity,
    retry: 1,
  })
}

export function useSaveClient() {
  return useMutate(
    async ({ id, values }: { id?: string; values: Insert<'clients'> }) => {
      if (id) return must(db().from('clients').update(values).eq('id', id).select().single())
      return must(db().from('clients').insert(values).select().single())
    },
    [keys.clients, ['consents']],
    (_r, v) => (v.id ? 'Ficha da cliente atualizada.' : 'Cliente adicionada.'),
  )
}

export function useArchiveClient() {
  return useMutate(
    async ({ id, archived }: { id: string; archived: boolean }) =>
      must(db().from('clients').update({ archived_at: archived ? new Date().toISOString() : null }).eq('id', id).select().single()),
    [keys.clients],
    (_r, v) => (v.archived ? 'Cliente arquivada.' : 'Cliente reativada.'),
  )
}

async function removePhotoFiles(paths: string[]) {
  if (!paths.length) return
  const { error } = await db().storage.from(PHOTO_BUCKET).remove(paths)
  if (error) throw error
}

export function useAnonymizeClient() {
  return useMutate(
    async ({ id }: { id: string }) => {
      const { data: photos, error } = await db().from('client_photos').select('storage_path').eq('client_id', id)
      if (error) throw error
      await removePhotoFiles((photos ?? []).map((p) => p.storage_path))
      return must(db().rpc('anonymize_client', { p_client_id: id }))
    },
    [keys.clients, keys.photos, keys.contacts, keys.reminders, keys.appointments, keys.treatments],
    'Dados pessoais anonimizados.',
  )
}

export function useDeleteClient() {
  const qc = useQueryClient()
  return useMutate(
    async ({ id }: { id: string }) => {
      const { data: photos, error } = await db().from('client_photos').select('storage_path').eq('client_id', id)
      if (error) throw error
      await removePhotoFiles((photos ?? []).map((p) => p.storage_path))
      await must(db().from('clients').delete().eq('id', id))
      // Tira-a já da lista, sem esperar pela nova leitura.
      qc.setQueryData<Client[]>(keys.clients, (old) => old?.filter((c) => c.id !== id))
      return true
    },
    [keys.clients, keys.photos, keys.contacts, keys.reminders, keys.appointments, keys.treatments, keys.payments],
    'Cliente e respetivos dados eliminados.',
  )
}

export function useSaveService() {
  return useMutate(
    async ({ id, values, rule }: { id?: string; values: Insert<'services'>; rule: Omit<Insert<'service_maintenance_rules'>, 'service_id'> }) => {
      const service = id
        ? await must(db().from('services').update(values).eq('id', id).select().single())
        : await must(db().from('services').insert(values).select().single())
      await must(db().from('service_maintenance_rules').upsert({ ...rule, service_id: service!.id }, { onConflict: 'service_id' }).select().single())
      return service
    },
    [keys.services],
    'Serviço guardado.',
  )
}

export function useSaveProduct() {
  return useMutate(
    async ({ id, values }: { id?: string; values: Insert<'products'> }) => {
      if (id) return must(db().from('products').update(values).eq('id', id).select().single())
      return must(db().from('products').insert(values).select().single())
    },
    [keys.products],
    (_r, v) => (v.id ? 'Produto atualizado.' : 'Produto adicionado.'),
  )
}

export function useDeleteProduct() {
  return useMutate(async ({ id }: { id: string }) => must(db().from('products').delete().eq('id', id)), [keys.products], 'Produto eliminado.')
}

export function useRegisterPurchase() {
  return useMutate(
    async (v: { productId: string; packages: number; totalPrice: number; spentOn: string; registerExpense: boolean }) =>
      must(
        db().rpc('register_product_purchase', {
          p_product_id: v.productId,
          p_packages: v.packages,
          p_total_price: v.totalPrice,
          p_spent_on: v.spentOn,
          p_register_expense: v.registerExpense,
        }),
      ),
    [keys.products, keys.expenses],
    'Entrada de stock registada.',
  )
}

export interface SaveTreatmentPayload {
  client_id: string
  appointment_id?: string | null
  service_id: string | null
  service_name?: string | null
  performed_on: string
  status?: 'completed' | 'cancelled' | 'no_show'
  description?: string | null
  price: number
  discount: number
  color_formula?: string | null
  technical_notes?: string | null
  next_maintenance_on?: string | null
  products: { id?: string; product_id: string | null; product_name?: string; unit?: string; quantity: number; unit_cost?: number }[]
  payment?: { amount: number; method: string; paid_on?: string } | null
}

export function useSaveTreatment() {
  return useMutate(
    async ({ id, payload }: { id?: string; payload: SaveTreatmentPayload }) =>
      must(db().rpc('save_treatment', { p_treatment_id: (id ?? null) as unknown as string, p_data: payload as never })) as Promise<string>,
    [keys.treatments, keys.reminders, keys.products, keys.payments, keys.appointments, ['treatment'], ['treatment_products']],
    (_r, v) => (v.id ? 'Atendimento atualizado.' : 'Atendimento registado.'),
  )
}

/** Vários atendimentos de uma vez (ex.: histórico anterior ao sistema), com uma só mensagem no fim. */
export function useSaveTreatmentsBatch() {
  return useMutate(
    async (payloads: SaveTreatmentPayload[]) => {
      const ids: string[] = []
      for (const p of payloads) {
        ids.push((await must(db().rpc('save_treatment', { p_treatment_id: null as unknown as string, p_data: p as never }))) as string)
      }
      return ids
    },
    [keys.treatments, keys.reminders, keys.products, keys.payments, keys.appointments, ['treatment'], ['treatment_products']],
    (ids) => (ids.length === 1 ? '1 atendimento registado.' : `${ids.length} atendimentos registados.`),
  )
}

export function useDeleteTreatment() {
  return useMutate(
    async ({ id }: { id: string }) => must(db().from('treatments').delete().eq('id', id)),
    [keys.treatments, keys.reminders, keys.products, keys.payments, ['treatment_products']],
    'Atendimento eliminado. O stock dos produtos foi reposto.',
  )
}

export function useSaveAppointment() {
  return useMutate(
    async ({ id, values }: { id?: string; values: Insert<'appointments'> }) => {
      if (id) return must(db().from('appointments').update(values).eq('id', id).select().single())
      return must(db().from('appointments').insert(values).select().single())
    },
    [keys.appointments],
    (_r, v) => (v.id ? 'Marcação atualizada.' : 'Marcação criada.'),
  )
}

/** Regista que a confirmação ou o lembrete da marcação foi enviado (ou anula o registo). */
export function useMarkAppointmentMessage() {
  return useMutate(
    async ({ id, kind, sent }: { id: string; kind: 'confirmation' | 'reminder'; sent: boolean }) => {
      const value = sent ? new Date().toISOString() : null
      const values = kind === 'confirmation' ? { confirmation_sent_at: value } : { reminder_sent_at: value }
      return must(db().from('appointments').update(values).eq('id', id).select().single())
    },
    [keys.appointments],
    (_r, v) => (!v.sent ? 'Registo de envio anulado.' : v.kind === 'confirmation' ? 'Confirmação registada como enviada.' : 'Lembrete registado como enviado.'),
  )
}

export function useSetAppointmentStatus() {
  const labels: Record<string, string> = {
    confirmed: 'Presença confirmada.',
    cancelled: 'Marcação cancelada.',
    no_show: 'Falta registada.',
    scheduled: 'Marcação reaberta.',
    completed: 'Marcação concluída.',
  }
  return useMutate(
    async ({ id, status }: { id: string; status: string }) => must(db().from('appointments').update({ status }).eq('id', id).select().single()),
    [keys.appointments],
    (_r, v) => labels[v.status],
  )
}

export function useDeleteAppointment() {
  return useMutate(async ({ id }: { id: string }) => must(db().from('appointments').delete().eq('id', id)), [keys.appointments], 'Marcação eliminada.')
}

export function useSaveExpense() {
  return useMutate(
    async ({ id, values }: { id?: string; values: Insert<'expenses'> }) => {
      if (id) return must(db().from('expenses').update(values).eq('id', id).select().single())
      return must(db().from('expenses').insert(values).select().single())
    },
    [keys.expenses],
    (_r, v) => (v.id ? 'Despesa atualizada.' : 'Despesa registada.'),
  )
}

export function useDeleteExpense() {
  return useMutate(async ({ id }: { id: string }) => must(db().from('expenses').delete().eq('id', id)), [keys.expenses], 'Despesa eliminada.')
}

export function useSavePayment() {
  return useMutate(
    async ({ id, values }: { id?: string; values: Insert<'payments'> }) => {
      if (id) return must(db().from('payments').update(values).eq('id', id).select().single())
      return must(db().from('payments').insert(values).select().single())
    },
    [keys.payments],
    'Pagamento guardado.',
  )
}

export function useDeletePayment() {
  return useMutate(async ({ id }: { id: string }) => must(db().from('payments').delete().eq('id', id)), [keys.payments], 'Pagamento eliminado.')
}

export function useSaveContact() {
  return useMutate(
    async ({ id, values }: { id?: string; values: Insert<'contact_history'> }) => {
      if (id) return must(db().from('contact_history').update(values).eq('id', id).select().single())
      return must(db().from('contact_history').insert(values).select().single())
    },
    [keys.contacts],
    (_r, v) => (v.id ? 'Contacto atualizado.' : 'Contacto registado no histórico.'),
  )
}

export function useDeleteContact() {
  return useMutate(async ({ id }: { id: string }) => must(db().from('contact_history').delete().eq('id', id)), [keys.contacts], 'Contacto eliminado.')
}

export function useUpdateReminder() {
  return useMutate(
    async ({ id, values }: { id: string; values: Update<'maintenance_reminders'> }) =>
      must(db().from('maintenance_reminders').update(values).eq('id', id).select().single()),
    [keys.reminders],
    'Previsão de manutenção atualizada.',
  )
}

export function useUpsertReminder() {
  return useMutate(
    async (values: Insert<'maintenance_reminders'>) =>
      must(db().from('maintenance_reminders').upsert(values, { onConflict: 'client_id,service_id' }).select().single()),
    [keys.reminders],
    'Previsão individual guardada.',
  )
}

export function useSaveProfile() {
  return useMutate(
    async (values: Update<'profiles'>) => {
      const { data: u } = await db().auth.getUser()
      return must(db().from('profiles').update(values).eq('id', u.user!.id).select().single())
    },
    [keys.profile],
    'Definições guardadas.',
  )
}

/** Comprime a imagem no browser (máx. 1600 px, JPEG) antes de enviar. */
async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || /heic|heif/i.test(file.type)) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.85))
  } catch {
    return file
  }
}

export function useUploadPhotos() {
  return useMutate(
    async (v: { clientId: string; treatmentId?: string | null; kind: string; takenOn?: string; caption?: string; files: File[] }) => {
      const { data: u } = await db().auth.getUser()
      const uid = u.user!.id
      const created: ClientPhoto[] = []
      for (const file of v.files) {
        const blob = await compressImage(file)
        const ext = blob.type === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() ?? 'jpg').toLowerCase()
        const path = `${uid}/${v.clientId}/${crypto.randomUUID()}.${ext}`
        const { error: upErr } = await db().storage.from(PHOTO_BUCKET).upload(path, blob, {
          contentType: blob.type || file.type || 'image/jpeg',
          upsert: false,
        })
        if (upErr) throw upErr
        const { data, error } = await db()
          .from('client_photos')
          .insert({
            client_id: v.clientId,
            treatment_id: v.treatmentId ?? null,
            kind: v.kind,
            storage_path: path,
            taken_on: v.takenOn ?? todayISO(),
            caption: v.caption || null,
          })
          .select()
          .single()
        if (error) {
          await db().storage.from(PHOTO_BUCKET).remove([path])
          throw error
        }
        created.push(data)
      }
      return created
    },
    [keys.photos],
    (r) => (r.length === 1 ? 'Fotografia adicionada.' : `${r.length} fotografias adicionadas.`),
  )
}

export function useDeletePhoto() {
  return useMutate(
    async (photo: { id: string; storage_path: string }) => {
      await removePhotoFiles([photo.storage_path])
      return must(db().from('client_photos').delete().eq('id', photo.id))
    },
    [keys.photos],
    'Fotografia eliminada.',
  )
}

export function useUpdatePhoto() {
  return useMutate(
    async ({ id, values }: { id: string; values: Update<'client_photos'> }) => must(db().from('client_photos').update(values).eq('id', id).select().single()),
    [keys.photos],
    'Fotografia atualizada.',
  )
}
