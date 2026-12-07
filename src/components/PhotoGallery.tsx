import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, ImageOff, Lock, Trash2, Upload } from 'lucide-react'
import { useClients, useDeletePhoto, usePhotos, useSignedUrls, useTreatments, useUploadPhotos } from '@/data/hooks'
import { PHOTO_KIND, type PhotoKind } from '@/domain/constants'
import { formatDate, todayISO } from '@/lib/dates'
import type { ClientPhoto } from '@/lib/types'
import { Badge, EmptyState, Spinner } from './ui/misc'
import { Button } from './ui/Button'
import { ChipGroup, Input, Select } from './ui/Form'
import { Modal } from './ui/Modal'
import { ConfirmDialog } from './ui/ConfirmDialog'
import { cn } from '@/lib/cn'

export function PhotoUploader({ clientId, treatmentId, onDone }: { clientId: string; treatmentId?: string | null; onDone?: () => void }) {
  const upload = useUploadPhotos()
  const { data: treatments = [] } = useTreatments()
  const inputRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<PhotoKind>('antes')
  const [tId, setTId] = useState(treatmentId ?? '')
  const [date, setDate] = useState(todayISO())
  const [caption, setCaption] = useState('')
  const [files, setFiles] = useState<File[]>([])

  const clientTreatments = treatments.filter((t) => t.client_id === clientId).slice(0, 30)
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])

  const submit = async () => {
    if (!files.length) return
    const t = clientTreatments.find((x) => x.id === tId)
    const ok = await upload
      .mutateAsync({ clientId, treatmentId: tId || null, kind, takenOn: t?.performed_on ?? date, caption, files })
      .catch(() => null)
    if (ok) {
      setFiles([])
      setCaption('')
      onDone?.()
    }
  }

  return (
    <div className="grid gap-4">
      <ChipGroup label="Tipo" value={kind} onChange={setKind} options={(Object.keys(PHOTO_KIND) as PhotoKind[]).map((k) => ({ value: k, label: PHOTO_KIND[k] }))} />
      {!treatmentId && (
        <Select label="Associar a atendimento (opcional)" value={tId} onChange={(e) => setTId(e.target.value)}>
          <option value="">Nenhum</option>
          {clientTreatments.map((t) => <option key={t.id} value={t.id}>{formatDate(t.performed_on)} · {t.service_name}</option>)}
        </Select>
      )}
      {!tId && <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
      <Input label="Legenda (opcional)" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 10))}
        data-testid="photo-input"
      />
      <button type="button" onClick={() => inputRef.current?.click()} className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-line bg-white px-4 py-8 text-sm text-ink-soft hover:border-rose-200 hover:bg-rose-50/40">
        <Camera className="size-6 text-rose-500" />
        {files.length ? `${files.length} fotografia(s) selecionada(s)` : 'Tirar fotografia ou escolher da galeria'}
      </button>
      {previews.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {previews.map((src) => <img key={src} src={src} alt="" className="aspect-square rounded-xl object-cover" />)}
        </div>
      )}
      <Button onClick={submit} loading={upload.isPending} disabled={!files.length} icon={<Upload className="size-4" />}>Guardar fotografias</Button>
      <p className="flex items-center gap-1.5 text-xs text-ink-faint"><Lock className="size-3.5" /> Guardadas em armazenamento privado. As imagens são reduzidas antes do envio.</p>
    </div>
  )
}

export function PhotoGrid({ photos, showClient }: { photos: ClientPhoto[]; showClient?: boolean }) {
  const { data: urls = {}, isLoading } = useSignedUrls(photos.map((p) => p.storage_path))
  const { data: clients = [] } = useClients()
  const del = useDeletePhoto()
  const [viewing, setViewing] = useState<ClientPhoto | null>(null)
  const [toDelete, setToDelete] = useState<ClientPhoto | null>(null)
  const clientName = new Map(clients.map((c) => [c.id, c.full_name]))

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p) => (
          <button key={p.id} onClick={() => setViewing(p)} className="group relative aspect-[4/5] overflow-hidden rounded-2xl bg-sand text-left">
            {urls[p.storage_path] ? (
              <img src={urls[p.storage_path]} alt={`${PHOTO_KIND[p.kind as PhotoKind]} — ${formatDate(p.taken_on)}`} className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" loading="lazy" />
            ) : (
              <span className="flex size-full items-center justify-center text-ink-faint">{isLoading ? <Spinner /> : <ImageOff className="size-5" />}</span>
            )}
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent px-3 pt-8 pb-2.5 text-white">
              <span className="block text-[11px] font-semibold tracking-wider uppercase">{PHOTO_KIND[p.kind as PhotoKind]}</span>
              <span className="block truncate text-xs text-white/80">{showClient ? `${clientName.get(p.client_id) ?? ''} · ` : ''}{formatDate(p.taken_on)}</span>
            </span>
          </button>
        ))}
      </div>
      <Modal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing ? `${PHOTO_KIND[viewing.kind as PhotoKind]} · ${formatDate(viewing.taken_on)}` : ''}
        description={viewing?.caption ?? undefined}
        size="lg"
        footer={
          <>
            {viewing && showClient && <Link to={`/clientes/${viewing.client_id}?tab=fotografias`} className="mr-auto self-center text-sm font-medium text-rose-700">{clientName.get(viewing.client_id)}</Link>}
            <Button variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={() => { setToDelete(viewing); setViewing(null) }}>Eliminar</Button>
          </>
        }
      >
        {viewing && urls[viewing.storage_path] && <img src={urls[viewing.storage_path]} alt="" className="mx-auto max-h-[65dvh] rounded-2xl object-contain" />}
      </Modal>
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminar fotografia?"
        description="A fotografia será apagada definitivamente do armazenamento."
        danger
        confirmLabel="Eliminar"
        loading={del.isPending}
        onConfirm={async () => { if (toDelete) await del.mutateAsync(toDelete).catch(() => null); setToDelete(null) }}
      />
    </>
  )
}

/** Galeria da cliente, agrupada por atendimento (antes/depois). */
export function ClientGallery({ clientId, hasConsent, onEnableConsent }: { clientId: string; hasConsent: boolean; onEnableConsent: () => void }) {
  const { data: photos = [], isLoading } = usePhotos()
  const [adding, setAdding] = useState(false)
  const list = photos.filter((p) => p.client_id === clientId)

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">{list.length} fotografias</p>
        <Button size="sm" icon={<Camera className="size-4" />} onClick={() => setAdding(true)} disabled={!hasConsent}>Adicionar</Button>
      </div>
      {!hasConsent && (
        <div className="mb-4 flex flex-col gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between">
          <span>Sem consentimento para fotografias. Registe a autorização da cliente antes de adicionar imagens.</span>
          <Button size="sm" variant="secondary" onClick={onEnableConsent}>Editar consentimento</Button>
        </div>
      )}
      {isLoading ? <Spinner /> : list.length === 0 ? (
        <EmptyState icon={<Camera className="size-6" />} title="Sem fotografias" description="Adicione fotografias de antes e depois para acompanhar a evolução." />
      ) : (
        <PhotoGrid photos={list} />
      )}
      <Modal open={adding} onClose={() => setAdding(false)} title="Adicionar fotografias" size="sm">
        <PhotoUploader clientId={clientId} onDone={() => setAdding(false)} />
      </Modal>
    </div>
  )
}

export function PhotoKindBadge({ kind }: { kind: string }) {
  return <Badge tone={kind === 'antes' ? 'neutral' : kind === 'depois' ? 'accent' : 'muted'} className={cn('uppercase')}>{PHOTO_KIND[kind as PhotoKind] ?? kind}</Badge>
}
