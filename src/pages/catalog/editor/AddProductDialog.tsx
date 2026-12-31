import { useEffect, useState } from 'react'
import { BoxIcon, CloseIcon, DollarSignIcon, SearchIcon, TagIcon } from '../../../components/icons'
import { Tip, buttonPrimary } from '../../../components/ifood/ui'
import { MoneyField } from '../../../components/form/MoneyField'
import { TextField } from '../../../components/form/TextField'
import { ApiError } from '../../../lib/api'
import { fetchOwnMenuItems, type OwnMenuItem } from '../../../lib/catalog'
import { formatCurrency } from '../../../lib/format'
import { parseMoney } from '../../../lib/money'

interface AddProductDialogProps {
  token: string
  companyId: string
  categoryName: string | null
  onClose: () => void
  // Traz um produto do cadastro para o catálogo.
  onAdd: (item: { productId: string; price: number }) => Promise<void>
  onCreate: (product: { name: string; price: number }) => Promise<void>
}

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Não foi possível concluir. Tente de novo.')

export function AddProductDialog({ token, companyId, categoryName, onClose, onAdd, onCreate }: AddProductDialogProps) {
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<OwnMenuItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')

  useEffect(() => {
    let stale = false
    const timer = setTimeout(
      () => {
        fetchOwnMenuItems(token, companyId, search.trim())
          .then((result) => {
            if (!stale) setItems(result.filter((item) => !item.in_menu))
          })
          .catch((err) => {
            if (!stale) setError(errorText(err))
          })
      },
      search ? 300 : 0
    )
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [token, companyId, search])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  async function add(item: OwnMenuItem) {
    setBusyId(item.product_id)
    setError(null)
    try {
      await onAdd({ productId: item.product_id, price: item.product_price })
      setItems((current) => current?.filter((entry) => entry.product_id !== item.product_id) ?? null)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusyId(null)
    }
  }

  async function create() {
    const value = parseMoney(price)
    if (!name.trim()) return setError('Informe o nome do produto.')
    if (!value || value <= 0) return setError('Informe o preço do produto.')
    setBusyId('new')
    setError(null)
    try {
      await onCreate({ name: name.trim(), price: value })
    } catch (err) {
      setError(errorText(err))
      setBusyId(null)
    }
  }

  const tab = (active: boolean) =>
    `flex-1 rounded-lg px-3 py-2 text-[13px] font-bold transition ${active ? 'bg-[var(--blue-500)] text-white' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'}`

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Adicionar produto ao catálogo"
        className="flex max-h-[90vh] w-full max-w-[520px] flex-col rounded-t-3xl bg-[var(--surface)] p-5 shadow-[var(--card-shadow)] sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-[var(--ink)]">Adicionar produto</h2>
            {categoryName && <p className="text-[13px] text-[var(--ink-soft)]">Vai entrar em {categoryName}.</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-[var(--ink-soft)] hover:bg-[var(--page)]">
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex rounded-xl bg-[var(--page)] p-1">
          <button type="button" onClick={() => setMode('existing')} className={tab(mode === 'existing')}>
            Já está cadastrado
          </button>
          <button type="button" onClick={() => setMode('new')} className={tab(mode === 'new')}>
            Produto novo
          </button>
        </div>

        {error && (
          <div className="mt-3">
            <Tip tone="bad">{error}</Tip>
          </div>
        )}

        {mode === 'existing' ? (
          <>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--page)] px-3.5 py-2.5">
              <SearchIcon className="h-4 w-4 flex-none text-[var(--muted)]" />
              <input
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Procurar no cadastro pelo nome"
                className="w-full bg-transparent text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
              />
            </div>
            <ul className="mt-3 min-h-[180px] flex-1 divide-y divide-[var(--border)] overflow-y-auto">
              {items === null && !error && <li className="py-8 text-center text-[13px] text-[var(--muted)]">Carregando…</li>}
              {items?.length === 0 && (
                <li className="py-8 text-center text-[13px] text-[var(--muted)]">
                  Nenhum produto fora do catálogo com esse nome.
                </li>
              )}
              {items?.slice(0, 100).map((item) => (
                <li key={item.product_id} className="flex items-center gap-3 py-2.5 pr-1">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-[var(--page)] text-[var(--muted)]">
                    <BoxIcon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold text-[var(--ink)]">{item.name}</span>
                    <span className="block text-[12px] text-[var(--muted)]">
                      {item.product_price > 0 ? formatCurrency(item.product_price) : 'Sem preço: entra pausado'}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void add(item)}
                    className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-[var(--blue-700)] ring-1 ring-[var(--blue-300)] hover:bg-[var(--blue-100)] disabled:opacity-50"
                  >
                    {busyId === item.product_id ? 'Adicionando…' : 'Adicionar'}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <TextField label="Nome" icon={<TagIcon className="h-4 w-4" />} value={name} maxLength={255} onChange={(event) => setName(event.target.value)} />
            <MoneyField label="Preço" icon={<DollarSignIcon className="h-4 w-4" />} value={price} onChange={(event) => setPrice(event.target.value)} />
            <p className="text-[12.5px] text-[var(--muted)]">
              O produto também entra no seu cadastro. Os dados da nota fiscal você completa depois, em Produtos.
            </p>
            <button type="button" onClick={() => void create()} disabled={busyId !== null} className={buttonPrimary}>
              {busyId === 'new' ? 'Criando…' : 'Criar e editar'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
