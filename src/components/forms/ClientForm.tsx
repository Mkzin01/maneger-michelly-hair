import { useEffect, useState } from 'react'
import { z } from 'zod'
import { Modal } from '@/components/ui/Modal'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { DeleteClientDialog } from '@/components/DeleteClientDialog'
import { Input, Switch, Textarea } from '@/components/ui/Form'
import { useHasNifColumn, useSaveClient } from '@/data/hooks'
import { normalizePhone } from '@/lib/phone'
import { todayISO } from '@/lib/dates'
import { cleanNif, clientNif, clientNotes, formatNif, isValidNif, joinNotesNif } from '@/lib/nif'
import type { Client } from '@/lib/types'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Indique o nome completo.').max(120, 'Nome demasiado longo.'),
  phone: z.string().trim().optional().refine((v) => !v || normalizePhone(v) !== null, 'Telefone inválido (ex.: 912 345 678).'),
  instagram: z.string().trim().optional().refine((v) => !v || /^@?[A-Za-z0-9._]{1,30}$/.test(v), 'Utilizador de Instagram inválido.'),
  nif: z.string().trim().optional().refine((v) => !v || isValidNif(v), 'NIF inválido (9 dígitos).'),
  registered_on: z.string().min(10, 'Indique a data de registo.'),
  notes: z.string().max(4000).optional(),
  technical_notes: z.string().max(4000).optional(),
})

type FormValues = z.input<typeof schema> & { photo_consent: boolean; marketing_consent: boolean }

const empty = (name = ''): FormValues => ({
  full_name: name,
  phone: '',
  instagram: '',
  nif: '',
  registered_on: todayISO(),
  notes: '',
  technical_notes: '',
  photo_consent: false,
  marketing_consent: false,
})

export function ClientFormModal({
  open,
  onClose,
  client,
  initialName,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  client?: Client | null
  initialName?: string
  onSaved?: (c: Client) => void
}) {
  const [values, setValues] = useState<FormValues>(empty())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useSaveClient()
  // A coluna `nif` só existe depois da atualização SQL; até lá o NIF vai nas observações.
  const nifColumn = useHasNifColumn()
  const hasNifColumn = (client ? 'nif' in client : false) || nifColumn.data === true
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setValues(
      client
        ? {
            full_name: client.full_name,
            phone: client.phone ?? '',
            instagram: client.instagram ?? '',
            nif: formatNif(clientNif(client)),
            registered_on: client.registered_on,
            notes: clientNotes(client),
            technical_notes: client.technical_notes ?? '',
            photo_consent: client.photo_consent,
            marketing_consent: client.marketing_consent,
          }
        : empty(initialName ?? ''),
    )
  }, [open, client, initialName])

  const set = <K extends keyof FormValues>(k: K, v: FormValues[K]) => setValues((s) => ({ ...s, [k]: v }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = schema.safeParse(values)
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] ??= issue.message
      setErrors(errs)
      return
    }
    const d = parsed.data
    const saved = await save.mutateAsync({
      id: client?.id,
      values: {
        full_name: d.full_name.replace(/\s+/g, ' '),
        phone: normalizePhone(d.phone),
        instagram: d.instagram ? d.instagram.replace(/^@/, '') : null,
        ...(hasNifColumn
          ? { nif: d.nif ? cleanNif(d.nif) : null, notes: d.notes?.trim() || null }
          : { notes: joinNotesNif(d.nif ? cleanNif(d.nif) : null, d.notes ?? '') }),
        registered_on: d.registered_on,
        technical_notes: d.technical_notes?.trim() || null,
        photo_consent: values.photo_consent,
        marketing_consent: values.marketing_consent,
      },
    }).catch(() => null)
    if (saved) {
      onSaved?.(saved)
      onClose()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={client ? 'Editar cliente' : 'Nova cliente'}
      description="Recolha apenas os dados necessários ao atendimento."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="client-form" loading={save.isPending}>Guardar</Button>
        </>
      }
    >
      <form id="client-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Input label="Nome completo" required autoComplete="off" autoCapitalize="words" enterKeyHint="next" value={values.full_name} onChange={(e) => set('full_name', e.target.value)} error={errors.full_name} fieldClassName="sm:col-span-2" data-autofocus />
        <Input label="Telefone" type="tel" inputMode="tel" placeholder="912 345 678" value={values.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} hint="Usado para abrir o WhatsApp." />
        <Input label="Instagram (opcional)" leading="@" placeholder="utilizador" value={values.instagram?.replace(/^@/, '')} onChange={(e) => set('instagram', e.target.value)} error={errors.instagram} />
        <Input label="NIF (opcional)" inputMode="numeric" autoComplete="off" placeholder="123 456 789" value={values.nif} onChange={(e) => set('nif', e.target.value)} error={errors.nif} hint="Para faturas com contribuinte." />
        <Input label="Data de registo" type="date" value={values.registered_on} onChange={(e) => set('registered_on', e.target.value)} error={errors.registered_on} />
        <Textarea label="Observações" value={values.notes} onChange={(e) => set('notes', e.target.value)} fieldClassName="sm:col-span-2" placeholder="Preferências, alergias conhecidas, etc." />
        <Textarea label="Observações técnicas" value={values.technical_notes} onChange={(e) => set('technical_notes', e.target.value)} fieldClassName="sm:col-span-2" placeholder="Tipo de cabelo, sensibilidade do couro cabeludo, histórico químico…" />
        <div className="grid gap-3 sm:col-span-2">
          <p className="text-[13px] font-medium text-ink-soft">Consentimentos (RGPD) — registados separadamente no histórico</p>
          <Switch
            checked={values.photo_consent}
            onChange={(v) => set('photo_consent', v)}
            label="Autoriza fotografias"
            description="Fotografias antes/depois guardadas de forma privada, apenas para acompanhamento técnico."
          />
          <Switch
            checked={values.marketing_consent}
            onChange={(v) => set('marketing_consent', v)}
            label="Autoriza comunicações comerciais"
            description="Lembretes de manutenção e convites por WhatsApp/SMS."
          />
        </div>
        {client && (
          <div className="border-t border-line/60 pt-4 sm:col-span-2">
            <Button variant="ghost" className="w-full text-danger sm:w-auto" icon={<Trash2 className="size-4" />} onClick={() => setDeleting(true)}>
              Eliminar cliente
            </Button>
          </div>
        )}
      </form>
      {client && <DeleteClientDialog client={client} open={deleting} onClose={() => setDeleting(false)} onDeleted={onClose} />}
    </Modal>
  )
}
