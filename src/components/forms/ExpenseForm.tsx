import { useEffect, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { ChipGroup, Input, Textarea } from '@/components/ui/Form'
import { useSaveExpense } from '@/data/hooks'
import { EXPENSE_CATEGORY, type ExpenseCategory } from '@/domain/constants'
import { todayISO } from '@/lib/dates'
import { parseDecimal } from '@/lib/format'
import type { Expense } from '@/lib/types'

export function ExpenseFormModal({ open, onClose, expense }: { open: boolean; onClose: () => void; expense?: Expense | null }) {
  const save = useSaveExpense()
  const [category, setCategory] = useState<ExpenseCategory>('materiais')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setErrors({})
    setCategory((expense?.category as ExpenseCategory) ?? 'materiais')
    setDescription(expense?.description ?? '')
    setAmount(expense ? String(expense.amount).replace('.', ',') : '')
    setDate(expense?.spent_on ?? todayISO())
    setNotes(expense?.notes ?? '')
  }, [open, expense])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = parseDecimal(amount)
    const errs: Record<string, string> = {}
    if (description.trim().length < 2) errs.description = 'Descreva a despesa.'
    if (!value || value <= 0) errs.amount = 'Indique um valor superior a 0 €.'
    if (!date) errs.date = 'Indique a data.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const ok = await save
      .mutateAsync({ id: expense?.id, values: { category, description: description.trim(), amount: value!, spent_on: date, notes: notes.trim() || null } })
      .catch(() => null)
    if (ok) onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={expense ? 'Editar despesa' : 'Registar despesa'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="expense-form" loading={save.isPending}>Guardar</Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={submit} className="grid gap-4" noValidate>
        <ChipGroup label="Categoria" value={category} onChange={setCategory} options={Object.entries(EXPENSE_CATEGORY).map(([v, l]) => ({ value: v as ExpenseCategory, label: v === 'outros' ? 'Outros' : l }))} />
        <Input label="Descrição" required value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} placeholder={category === 'renda' ? 'Renda do espaço' : 'Ex.: luvas descartáveis'} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Valor" required inputMode="decimal" suffix="€" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} placeholder="0,00" />
          <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        </div>
        {category === 'produtos' && (
          <p className="rounded-2xl bg-gold-soft px-4 py-3 text-[13px] text-ink-soft">
            Para dar entrada de stock, use <strong>Produtos → Registar compra</strong>: atualiza o stock e regista a despesa automaticamente.
          </p>
        )}
        <Textarea label="Notas (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </form>
    </Modal>
  )
}
