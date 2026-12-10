import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Package, PackagePlus, Plus, Search } from 'lucide-react'
import { useDeleteProduct, useProducts, useRegisterPurchase, useSaveProduct, useTreatmentProducts } from '@/data/hooks'
import { PRODUCT_UNITS, type ProductUnit } from '@/domain/constants'
import { STOCK_LEVEL, stockLevel, unitCost } from '@/domain/stock'
import { todayISO } from '@/lib/dates'
import { formatEuro, formatNumber, normalizeSearch, parseDecimal, round2, UNIT_LABEL } from '@/lib/format'
import type { Product } from '@/lib/types'
import { Badge, Card, EmptyState, PageHeader, PageLoader, Segmented, Stat } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { ChipGroup, Input, Switch, Textarea } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/cn'

type Filter = 'todos' | 'alerta' | 'inativos'

export default function ProductsPage() {
  const { data: products = [], isLoading } = useProducts()
  const { data: usage = [] } = useTreatmentProducts()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('todos')
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [purchase, setPurchase] = useState<Product | null>(null)

  useEffect(() => {
    const pid = params.get('p')
    if (pid && products.length) {
      const p = products.find((x) => x.id === pid)
      if (p) setEditing(p)
      setParams((s) => { s.delete('p'); return s }, { replace: true })
    }
  }, [params, products, setParams])

  const alerts = products.filter((p) => p.active && stockLevel(p) !== 'ok')
  const list = useMemo(() => {
    const t = normalizeSearch(q)
    return products.filter((p) => {
      if (filter === 'alerta' && !(p.active && stockLevel(p) !== 'ok')) return false
      if (filter === 'inativos' ? p.active : !p.active) return false
      return !t || normalizeSearch(`${p.name} ${p.brand ?? ''} ${p.category ?? ''}`).includes(t)
    })
  }, [products, q, filter])

  const stockValue = round2(products.filter((p) => p.active).reduce((s, p) => s + Math.max(Number(p.quantity_available), 0) * Number(p.unit_cost), 0))
  const usageByProduct = useMemo(() => {
    const m = new Map<string, number>()
    for (const u of usage) if (u.product_id) m.set(u.product_id, (m.get(u.product_id) ?? 0) + Number(u.quantity))
    return m
  }, [usage])

  if (isLoading) return <PageLoader />

  return (
    <div>
      <PageHeader title="Produtos e stock" subtitle="Custos calculados automaticamente por ml, g ou unidade" actions={<Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Novo produto</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Produtos ativos" value={products.filter((p) => p.active).length} />
        <Stat label="Alertas de stock" value={alerts.length} onClick={() => setFilter('alerta')} />
        <Stat label="Valor em stock" value={formatEuro(stockValue)} hint="Ao custo de compra" className="col-span-2 sm:col-span-1" />
      </div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input className="h-11" placeholder="Pesquisar produto, marca ou categoria" leading={<Search className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar produtos" fieldClassName="flex-1" />
        <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'todos', label: 'Ativos' }, { value: 'alerta', label: 'Stock baixo', count: alerts.length }, { value: 'inativos', label: 'Inativos' }]} />
      </div>

      {list.length === 0 ? (
        <Card><EmptyState icon={<Package className="size-6" />} title={products.length ? 'Nenhum produto encontrado' : 'Ainda não há produtos'} description={products.length ? undefined : 'Registe os produtos que utiliza para calcular custos e controlar o stock.'} action={!products.length ? <Button onClick={() => setEditing('new')}>Adicionar produto</Button> : undefined} /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => {
            const lvl = stockLevel(p)
            const pct = p.min_stock > 0 ? Math.min(100, (Number(p.quantity_available) / (Number(p.min_stock) * 3)) * 100) : 100
            return (
              <Card key={p.id} className="flex flex-col p-4">
                <button className="flex-1 text-left" onClick={() => setEditing(p)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="truncate text-[13px] text-ink-faint">{[p.brand, p.category].filter(Boolean).join(' · ') || '—'}</p>
                    </div>
                    <Badge tone={STOCK_LEVEL[lvl].tone}>{STOCK_LEVEL[lvl].label}</Badge>
                  </div>
                  <p className="tabular mt-3 font-display text-3xl font-semibold">{formatNumber(p.quantity_available)} <span className="font-sans text-sm font-normal text-ink-faint">{UNIT_LABEL[p.unit]}</span></p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand">
                    <div className={cn('h-full rounded-full', lvl === 'ok' ? 'bg-success' : lvl === 'baixo' ? 'bg-warning' : 'bg-danger')} style={{ width: `${Math.max(pct, 3)}%` }} />
                  </div>
                  <p className="tabular mt-2 text-xs text-ink-faint">
                    Mín. {formatNumber(p.min_stock)} {UNIT_LABEL[p.unit]} · {formatEuro(p.unit_cost)}/{UNIT_LABEL[p.unit]} · usado: {formatNumber(usageByProduct.get(p.id) ?? 0)} {UNIT_LABEL[p.unit]}
                  </p>
                </button>
                <Button size="sm" variant="secondary" className="mt-3" icon={<PackagePlus className="size-4" />} onClick={() => setPurchase(p)}>Registar compra</Button>
              </Card>
            )
          })}
        </div>
      )}

      <ProductFormModal open={!!editing} product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      <PurchaseModal product={purchase} onClose={() => setPurchase(null)} />
    </div>
  )
}

function ProductFormModal({ open, onClose, product }: { open: boolean; onClose: () => void; product: Product | null }) {
  const save = useSaveProduct()
  const del = useDeleteProduct()
  const [v, setV] = useState({ name: '', brand: '', category: '', unit: 'ml' as ProductUnit, package_size: '', purchase_price: '', quantity_available: '', min_stock: '', active: true, notes: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    if (!open) return
    setErrors({})
    const n = (x: number | null | undefined) => (x == null ? '' : String(x).replace('.', ','))
    setV(
      product
        ? { name: product.name, brand: product.brand ?? '', category: product.category ?? '', unit: product.unit as ProductUnit, package_size: n(product.package_size), purchase_price: n(product.purchase_price), quantity_available: n(product.quantity_available), min_stock: n(product.min_stock), active: product.active, notes: product.notes ?? '' }
        : { name: '', brand: '', category: '', unit: 'ml', package_size: '', purchase_price: '', quantity_available: '', min_stock: '', active: true, notes: '' },
    )
  }, [open, product])

  const set = (k: keyof typeof v, val: string | boolean) => setV((s) => ({ ...s, [k]: val }))
  const size = parseDecimal(v.package_size)
  const price = parseDecimal(v.purchase_price)
  const cost = size && price != null ? unitCost(price, size) : null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    const qty = v.quantity_available.trim() ? parseDecimal(v.quantity_available) : 0
    const min = v.min_stock.trim() ? parseDecimal(v.min_stock) : 0
    if (v.name.trim().length < 2) errs.name = 'Indique o nome.'
    if (!size || size <= 0) errs.package_size = 'Quantidade da embalagem inválida.'
    if (price === null || price < 0) errs.purchase_price = 'Preço inválido.'
    if (qty === null) errs.quantity_available = 'Quantidade inválida.'
    if (min === null || min < 0) errs.min_stock = 'Stock mínimo inválido.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const ok = await save
      .mutateAsync({ id: product?.id, values: { name: v.name.trim(), brand: v.brand.trim() || null, category: v.category.trim() || null, unit: v.unit, package_size: size!, purchase_price: price!, quantity_available: qty!, min_stock: min!, active: v.active, notes: v.notes.trim() || null } })
      .catch(() => null)
    if (ok) onClose()
  }

  return (
    <>
      <Modal
        open={open && !confirmDel}
        onClose={onClose}
        title={product ? 'Editar produto' : 'Novo produto'}
        footer={
          <>
            {product && <Button variant="ghost" className="mr-auto text-danger" onClick={() => setConfirmDel(true)}>Eliminar</Button>}
            <Button variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button type="submit" form="product-form" loading={save.isPending}>Guardar</Button>
          </>
        }
      >
        <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Input label="Nome" required value={v.name} onChange={(e) => set('name', e.target.value)} error={errors.name} fieldClassName="sm:col-span-2" />
          <Input label="Marca" value={v.brand} onChange={(e) => set('brand', e.target.value)} />
          <Input label="Categoria" value={v.category} onChange={(e) => set('category', e.target.value)} placeholder="Coloração, oxidante, tratamento…" list="product-categories" />
          <datalist id="product-categories">
            {['Coloração', 'Oxidante', 'Descolorante', 'Tratamento', 'Alisamento', 'Champô', 'Máscara', 'Finalização', 'Descartáveis'].map((c) => <option key={c} value={c} />)}
          </datalist>
          <ChipGroup className="sm:col-span-2" label="Unidade de medida" value={v.unit} onChange={(u) => set('unit', u)} options={(Object.keys(PRODUCT_UNITS) as ProductUnit[]).map((u) => ({ value: u, label: PRODUCT_UNITS[u] }))} />
          <Input label="Quantidade da embalagem" required inputMode="decimal" suffix={UNIT_LABEL[v.unit]} value={v.package_size} onChange={(e) => set('package_size', e.target.value)} error={errors.package_size} />
          <Input label="Preço de compra (embalagem)" required inputMode="decimal" suffix="€" value={v.purchase_price} onChange={(e) => set('purchase_price', e.target.value)} error={errors.purchase_price} />
          <div className="rounded-2xl bg-gold-soft px-4 py-3 text-sm sm:col-span-2">
            Custo por {UNIT_LABEL[v.unit]}: <strong className="tabular">{cost != null ? formatEuro(cost) : '—'}</strong>
            {cost != null && cost < 0.01 && cost > 0 && <span className="text-ink-faint"> ({cost.toFixed(4).replace('.', ',')} €)</span>}
          </div>
          <Input label="Quantidade disponível" inputMode="decimal" suffix={UNIT_LABEL[v.unit]} value={v.quantity_available} onChange={(e) => set('quantity_available', e.target.value)} error={errors.quantity_available} hint="Total em stock (não nº de embalagens)." />
          <Input label="Stock mínimo" inputMode="decimal" suffix={UNIT_LABEL[v.unit]} value={v.min_stock} onChange={(e) => set('min_stock', e.target.value)} error={errors.min_stock} hint="Abaixo deste valor surge um alerta." />
          <Textarea label="Notas" value={v.notes} onChange={(e) => set('notes', e.target.value)} rows={2} fieldClassName="sm:col-span-2" />
          <div className="sm:col-span-2"><Switch checked={v.active} onChange={(b) => set('active', b)} label="Produto ativo" description="Produtos inativos não aparecem ao registar atendimentos." /></div>
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Eliminar produto?"
        description="O histórico dos atendimentos mantém o nome e o custo do produto. Em alternativa, pode apenas desativá-lo."
        danger
        confirmLabel="Eliminar"
        loading={del.isPending}
        onConfirm={async () => { await del.mutateAsync({ id: product!.id }).catch(() => null); setConfirmDel(false); onClose() }}
      />
    </>
  )
}

function PurchaseModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const reg = useRegisterPurchase()
  const [packages, setPackages] = useState('1')
  const [total, setTotal] = useState('')
  const [date, setDate] = useState(todayISO())
  const [expense, setExpense] = useState(true)

  useEffect(() => {
    if (!product) return
    setPackages('1')
    setTotal(String(product.purchase_price).replace('.', ','))
    setDate(todayISO())
    setExpense(true)
  }, [product])

  if (!product) return null
  const n = parseDecimal(packages) ?? 0
  const t = parseDecimal(total) ?? 0

  return (
    <Modal
      open={!!product}
      onClose={onClose}
      title="Registar compra"
      description={product.name}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button
            loading={reg.isPending}
            disabled={!(n > 0)}
            onClick={async () => {
              const ok = await reg.mutateAsync({ productId: product.id, packages: n, totalPrice: t, spentOn: date, registerExpense: expense }).then(() => true).catch(() => false)
              if (ok) onClose()
            }}
          >
            Registar
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Embalagens" inputMode="decimal" value={packages} onChange={(e) => { setPackages(e.target.value); const k = parseDecimal(e.target.value); if (k) setTotal(String(round2(k * Number(product.purchase_price))).replace('.', ',')) }} />
          <Input label="Valor total" inputMode="decimal" suffix="€" value={total} onChange={(e) => setTotal(e.target.value)} />
        </div>
        <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <p className="rounded-2xl bg-sand px-4 py-3 text-sm text-ink-soft">
          Entrada: <strong className="text-ink">+{formatNumber(n * Number(product.package_size))} {UNIT_LABEL[product.unit]}</strong> · stock final {formatNumber(Number(product.quantity_available) + n * Number(product.package_size))} {UNIT_LABEL[product.unit]}
        </p>
        <Switch checked={expense} onChange={setExpense} label="Registar como despesa de produtos" description="Aparece no financeiro como compra de stock." />
      </div>
    </Modal>
  )
}
