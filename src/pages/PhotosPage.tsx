import { useMemo, useState } from 'react'
import { Camera, Lock } from 'lucide-react'
import { useClients, usePhotos } from '@/data/hooks'
import { PHOTO_KIND, type PhotoKind } from '@/domain/constants'
import { Card, EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { ClientPicker } from '@/components/ClientPicker'
import { PhotoGrid, PhotoUploader } from '@/components/PhotoGallery'

export default function PhotosPage() {
  const { data: photos = [], isLoading } = usePhotos()
  const { data: clients = [] } = useClients()
  const [kind, setKind] = useState<PhotoKind | 'todas'>('todas')
  const [clientId, setClientId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [uploadClient, setUploadClient] = useState<string | null>(null)

  const list = useMemo(() => photos.filter((p) => (kind === 'todas' || p.kind === kind) && (!clientId || p.client_id === clientId)), [photos, kind, clientId])
  const selectedUploadClient = clients.find((c) => c.id === uploadClient)

  if (isLoading) return <PageLoader />

  return (
    <div>
      <PageHeader
        title="Fotografias"
        subtitle={<span className="inline-flex items-center gap-1.5"><Lock className="size-3.5" /> Armazenamento privado · links temporários válidos 1 hora</span>}
        actions={<Button icon={<Camera className="size-4" />} onClick={() => { setUploadClient(null); setAdding(true) }}>Adicionar</Button>}
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <ClientPicker label="Filtrar por cliente" value={clientId} onChange={setClientId} />
        <Segmented size="sm" value={kind} onChange={setKind} options={[{ value: 'todas', label: 'Todas' }, ...(Object.keys(PHOTO_KIND) as PhotoKind[]).map((k) => ({ value: k, label: PHOTO_KIND[k] }))]} />
      </div>
      {list.length === 0 ? (
        <Card><EmptyState icon={<Camera className="size-6" />} title="Sem fotografias" description="Apenas clientes com consentimento para fotografias podem ter imagens guardadas." /></Card>
      ) : (
        <PhotoGrid photos={list} showClient />
      )}
      <Modal open={adding} onClose={() => setAdding(false)} title="Adicionar fotografias" size="sm">
        <div className="grid gap-4">
          <ClientPicker value={uploadClient} onChange={setUploadClient} />
          {selectedUploadClient && !selectedUploadClient.photo_consent && (
            <p className="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning">Esta cliente não autorizou fotografias. Atualize o consentimento na ficha.</p>
          )}
          {selectedUploadClient?.photo_consent && <PhotoUploader key={selectedUploadClient.id} clientId={selectedUploadClient.id} onDone={() => setAdding(false)} />}
        </div>
      </Modal>
    </div>
  )
}
