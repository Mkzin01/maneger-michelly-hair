import { useLocation, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useDeleteClient } from '@/data/hooks'
import type { Client } from '@/lib/types'

/**
 * Confirmação para eliminar uma cliente e todos os dados ligados a ela.
 * Depois de eliminar, sai da ficha (se estiver aberta) e volta à lista de clientes.
 */
export function DeleteClientDialog({
  client,
  open,
  onClose,
  onDeleted,
}: {
  client: Pick<Client, 'id' | 'full_name'>
  open: boolean
  onClose: () => void
  onDeleted?: () => void
}) {
  const del = useDeleteClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const confirm = async () => {
    const ok = await del.mutateAsync({ id: client.id }).then(() => true, () => false)
    onClose()
    if (!ok) return
    onDeleted?.()
    if (pathname.startsWith(`/clientes/${client.id}`)) navigate('/clientes', { replace: true })
  }

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`Eliminar ${client.full_name}?`}
      description="A ficha é apagada de vez, com os atendimentos, fotografias, contactos e marcações. Os pagamentos ficam no financeiro, sem o nome da cliente. Se só quer tirá-la da lista, use antes «Arquivar»."
      confirmLabel="Eliminar cliente"
      danger
      loading={del.isPending}
      onConfirm={confirm}
    />
  )
}
