import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { Select } from '../../../components/form/Select'
import { ArrowUpRightIcon, EyeIcon, PencilIcon, PlusIcon, SearchIcon } from '../../../components/icons'
import { Tip, buttonPrimary, buttonSecondary } from '../../../components/ifood/ui'
import { complementsError, draftsFromRecords, payloadFromDrafts } from '../../../components/product/ComplementsEditor'
import { ApiError } from '../../../lib/api'
import type { AuthCompany, AuthSession } from '../../../lib/auth'
import { deleteOwnMenuImage, uploadOwnMenuImage } from '../../../lib/catalog'
import {
  deleteCatalogBanner,
  fetchCatalogEditor,
  fetchEditorProduct,
  groupKey,
  groupProducts,
  reorderEditorImages,
  reorderEditorProducts,
  saveAppearance,
  saveEditorProduct,
  uploadCatalogBanner,
  withGroupPositions,
  type CatalogEditorData,
  type EditorProduct,
  type EditorProductDetails,
  type ProductSort,
} from '../../../lib/catalogEditor'
import {
  createCategoryProduct,
  deleteCategoryProduct,
  reorderCategoryProducts,
  updateCategoryProduct,
} from '../../../lib/categoryProducts'
import { parseMoney } from '../../../lib/money'
import { createProduct } from '../../../lib/products'
import { AddProductDialog } from './AddProductDialog'
import { AppearancePanel, type AppearanceDraft } from './AppearancePanel'
import { CatalogList, type ProductDrop } from './CatalogList'
import { CatalogPreview, type PreviewProduct } from './CatalogPreview'
import { ProductEditor, type ProductDraft } from './ProductEditor'

interface OwnCatalogEditorProps {
  session: AuthSession
  company: AuthCompany
}

const PUBLIC_URL = (import.meta.env.VITE_CARDAPIO_URL ?? 'https://cardapio.controledois.com.br').replace(/\/$/, '')

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback)

function draftOf(product: EditorProductDetails): ProductDraft {
  return {
    active: product.active,
    name: product.name,
    description: product.description,
    price: String(product.price),
    categoryIds: product.categories.map((category) => category.id),
    complements: draftsFromRecords(product.complements),
  }
}

// Compara só o que vai para o servidor: a chave local e o "enviando foto" de cada complemento não contam.
const complementsKey = (draft: ProductDraft) => JSON.stringify(payloadFromDrafts(draft.complements))
const draftKey = (draft: ProductDraft) =>
  JSON.stringify([
    draft.active,
    draft.name,
    draft.description,
    parseMoney(draft.price),
    [...draft.categoryIds].sort(),
    complementsKey(draft),
  ])

const appearanceOf = (data: CatalogEditorData): AppearanceDraft => ({
  brand: data.shop.color_default,
  background: data.shop.color_background,
})

interface OpenProduct {
  product: EditorProductDetails
  initial: ProductDraft
  draft: ProductDraft
}

export function OwnCatalogEditor({ session, company }: OwnCatalogEditorProps) {
  const token = session.token.token
  const [data, setData] = useState<CatalogEditorData | null>(null)
  const [appearance, setAppearance] = useState<AppearanceDraft | null>(null)
  const [tab, setTab] = useState<'products' | 'appearance'>('products')
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit')
  const [search, setSearch] = useState('')
  const [openCategories, setOpenCategories] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<OpenProduct | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [productError, setProductError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyPhotos, setBusyPhotos] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [adding, setAdding] = useState<{ categoryId: string | null } | null>(null)
  const [newCategory, setNewCategory] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  // Ação que o usuário pediu com mudanças por salvar: só acontece se ele confirmar.
  const [leaving, setLeaving] = useState<{ run: () => void } | null>(null)
  const editorTop = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const fresh = await fetchCatalogEditor(token, company.id)
    setData(fresh)
    return fresh
  }, [token, company.id])

  useEffect(() => {
    let stale = false
    setData(null)
    setSelected(null)
    setError(null)
    fetchCatalogEditor(token, company.id)
      .then((fresh) => {
        if (stale) return
        setData(fresh)
        setAppearance(appearanceOf(fresh))
        const first = groupProducts(fresh.categories, fresh.products, fresh.shop.product_sort)[0]
        setOpenCategories(new Set(first ? [groupKey(first.id)] : []))
      })
      .catch((err) => {
        if (!stale) setError(errorText(err, 'Não foi possível carregar o catálogo.'))
      })
    return () => {
      stale = true
    }
  }, [token, company.id])

  const groups = useMemo(
    () => (data ? groupProducts(data.categories, data.products, data.shop.product_sort) : []),
    [data]
  )

  // As mudanças de ordem vão uma de cada vez, na sequência em que foram feitas. A tela já mudou; a resposta só vale
  // se nada mais novo aconteceu depois. Se falhar, volta ao que está salvo.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const sequence = useRef(0)
  function enqueue(action: () => Promise<Partial<CatalogEditorData> | void>) {
    const ticket = ++sequence.current
    setStatus('saving')
    setError(null)
    queue.current = queue.current.then(async () => {
      try {
        const patch = await action()
        if (ticket !== sequence.current) return
        if (patch) setData((current) => (current ? { ...current, ...patch } : current))
        setStatus('saved')
      } catch (err) {
        setError(errorText(err, 'Não foi possível salvar. Tente de novo.'))
        setStatus('idle')
        await load().catch(() => undefined)
      }
    })
  }

  useEffect(() => {
    if (status !== 'saved') return
    const timer = setTimeout(() => setStatus('idle'), 2500)
    return () => clearTimeout(timer)
  }, [status])

  const dirty = selected !== null && draftKey(selected.draft) !== draftKey(selected.initial)

  function guard(run: () => void) {
    if (dirty) setLeaving({ run })
    else run()
  }

  function replaceProduct(product: EditorProduct) {
    setData((current) => {
      if (!current) return current
      const exists = current.products.some((entry) => entry.product_id === product.product_id)
      return {
        ...current,
        products: exists
          ? current.products.map((entry) => (entry.product_id === product.product_id ? product : entry))
          : [...current.products, product],
      }
    })
  }

  const opening = useRef(0)
  async function openProduct(productId: string) {
    const ticket = ++opening.current
    setError(null)
    try {
      const product = await fetchEditorProduct(token, company.id, productId)
      if (ticket !== opening.current) return
      const initial = draftOf(product)
      setSelected({ product, initial, draft: initial })
      setProductError(null)
      setTab('products')
      setMobileView('edit')
      editorTop.current?.scrollIntoView({ block: 'nearest' })
    } catch (err) {
      setError(errorText(err, 'Não foi possível abrir o produto.'))
    }
  }

  function closeProduct() {
    opening.current++
    setSelected(null)
    setProductError(null)
  }

  function pickProduct(productId: string) {
    if (selected?.product.product_id === productId) return
    guard(() => void openProduct(productId))
  }

  function pickCategory(categoryId: string | null) {
    const key = groupKey(categoryId)
    setTab('products')
    setSearch('')
    setMobileView('edit')
    setOpenCategories((current) => new Set(current).add(key))
    setTimeout(
      () => document.querySelector(`[data-editor-category="${key}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      50
    )
  }

  function changeDraft(patch: Partial<ProductDraft>) {
    setSelected((current) => (current ? { ...current, draft: { ...current.draft, ...patch } } : current))
  }

  async function saveProduct() {
    if (!selected) return
    const { draft, initial, product } = selected
    const price = parseMoney(draft.price) ?? 0
    const complementsChanged = complementsKey(draft) !== complementsKey(initial)
    const problem =
      draft.active && price <= 0
        ? 'Informe o preço para mostrar o produto no catálogo.'
        : complementsChanged
          ? complementsError(draft.complements)
          : null
    if (problem) {
      setProductError(problem)
      return
    }
    setSaving(true)
    setProductError(null)
    try {
      const saved = await saveEditorProduct(token, company.id, product.product_id, {
        active: draft.active,
        name: draft.name,
        description: draft.description,
        price,
        category_ids: draft.categoryIds,
        ...(complementsChanged ? { complements: payloadFromDrafts(draft.complements) } : {}),
      })
      replaceProduct(saved)
      const next = draftOf(saved)
      setSelected((current) =>
        current?.product.product_id === saved.product_id ? { product: saved, initial: next, draft: next } : current
      )
      setStatus('saved')
    } catch (err) {
      setProductError(errorText(err, 'Não foi possível salvar o produto.'))
    } finally {
      setSaving(false)
    }
  }

  // As fotos são gravadas na hora; o resto do formulário continua como o usuário deixou.
  async function changePhotos(action: (productId: string) => Promise<unknown>) {
    if (!selected) return
    const productId = selected.product.product_id
    setBusyPhotos(true)
    setProductError(null)
    try {
      await action(productId)
    } catch (err) {
      setProductError(errorText(err, 'Não foi possível mudar as fotos. Use JPG, PNG ou WEBP de até 10 MB.'))
    }
    try {
      const { images } = await fetchEditorProduct(token, company.id, productId)
      setSelected((current) =>
        current?.product.product_id === productId ? { ...current, product: { ...current.product, images } } : current
      )
      setData((current) =>
        current
          ? {
              ...current,
              products: current.products.map((entry) => (entry.product_id === productId ? { ...entry, images } : entry)),
            }
          : current
      )
    } catch {
      // A lista de fotos volta certa na próxima vez que o produto for aberto.
    } finally {
      setBusyPhotos(false)
    }
  }

  function toggleActive(product: EditorProduct) {
    if (!product.active && product.price <= 0) {
      setError(`Informe o preço de "${product.name}" para mostrar no catálogo.`)
      pickProduct(product.product_id)
      return
    }
    replaceProduct({ ...product, active: !product.active })
    enqueue(async () => {
      await saveEditorProduct(token, company.id, product.product_id, { active: !product.active })
    })
  }

  function changeSort(sort: ProductSort) {
    if (!data || sort === data.shop.product_sort) return
    setData({ ...data, shop: { ...data.shop, product_sort: sort } })
    enqueue(async () => {
      const { products } = await saveAppearance(token, company.id, { product_sort: sort })
      return products ? { products } : undefined
    })
  }

  function reorderCategories(ids: string[]) {
    if (!data) return
    const byId = new Map(data.categories.map((category) => [category.id, category]))
    const categories = ids.flatMap((id, index) => {
      const category = byId.get(id)
      return category ? [{ ...category, position: index + 1 }] : []
    })
    setData({ ...data, categories })
    enqueue(async () => {
      await reorderCategoryProducts(token, company.id, ids)
    })
  }

  function dropProduct({ productId, fromCategoryId, toCategoryId, ids }: ProductDrop) {
    if (!data) return
    const moved = fromCategoryId !== toCategoryId
    // Só trocou de categoria e a ordem é automática (nome ou código): continua automática.
    const keepSort = moved && data.shop.product_sort !== 'manual'

    let products = data.products
    if (moved) {
      products = products.map((product) => {
        if (product.product_id !== productId) return product
        const categories = product.categories.filter((entry) => entry.id !== fromCategoryId && entry.id !== toCategoryId)
        if (toCategoryId) categories.push({ id: toCategoryId, position: null })
        return { ...product, categories }
      })
    }
    let sort = data.shop.product_sort
    if (!keepSort) {
      const next = groupProducts(data.categories, products, sort)
      const rank = new Map(ids.map((id, index) => [id, index]))
      next
        .find((group) => group.id === toCategoryId)
        ?.products.sort((a, b) => (rank.get(a.product_id) ?? ids.length) - (rank.get(b.product_id) ?? ids.length))
      products = withGroupPositions(products, next)
      sort = 'manual'
    }
    setData({ ...data, products, shop: { ...data.shop, product_sort: sort } })
    if (moved) setOpenCategories((current) => new Set(current).add(groupKey(toCategoryId)))

    enqueue(async () => {
      const result = await reorderEditorProducts(token, company.id, {
        category_id: toCategoryId,
        ...(moved ? { product_id: productId, from_category_id: fromCategoryId } : {}),
        ...(keepSort ? {} : { ids }),
      })
      return { products: result.products }
    })
  }

  async function createCategory() {
    const name = newCategory?.trim()
    if (!name || !data) return setNewCategory(null)
    setNewCategory(null)
    enqueue(async () => {
      const created = await createCategoryProduct(token, { company_id: company.id, name })
      setOpenCategories((current) => new Set(current).add(created.id))
      return { categories: (await fetchCatalogEditor(token, company.id)).categories }
    })
  }

  function renameCategory(id: string, name: string) {
    if (!data) return
    setData({ ...data, categories: data.categories.map((entry) => (entry.id === id ? { ...entry, name } : entry)) })
    enqueue(async () => {
      await updateCategoryProduct(token, id, { company_id: company.id, name })
    })
  }

  function confirmDeleteCategory() {
    const id = deleting
    setDeleting(null)
    if (!id || !data) return
    setData({
      ...data,
      categories: data.categories.filter((entry) => entry.id !== id),
      products: data.products.map((product) => ({
        ...product,
        categories: product.categories.filter((entry) => entry.id !== id),
      })),
    })
    enqueue(async () => {
      await deleteCategoryProduct(token, id)
    })
  }

  async function addProduct(productId: string, price: number) {
    const categoryId = adding?.categoryId ?? null
    const saved = await saveEditorProduct(token, company.id, productId, { active: price > 0 })
    replaceProduct(saved)
    if (categoryId && !saved.categories.some((entry) => entry.id === categoryId)) {
      const { products } = await reorderEditorProducts(token, company.id, {
        category_id: categoryId,
        product_id: productId,
        from_category_id: null,
      })
      setData((current) => (current ? { ...current, products } : current))
    }
    setStatus('saved')
  }

  async function saveColors() {
    if (!appearance) return
    setSaving(true)
    setError(null)
    try {
      await saveAppearance(token, company.id, {
        color_default: appearance.brand,
        color_background: appearance.background,
      })
      setData((current) =>
        current
          ? {
              ...current,
              shop: { ...current.shop, color_default: appearance.brand, color_background: appearance.background },
            }
          : current
      )
      setStatus('saved')
    } catch (err) {
      setError(errorText(err, 'Não foi possível salvar as cores.'))
    } finally {
      setSaving(false)
    }
  }

  async function changeBanner(action: () => Promise<string | null>) {
    setSaving(true)
    setError(null)
    try {
      const banner = await action()
      setData((current) => (current ? { ...current, shop: { ...current.shop, banner_url: banner } } : current))
      setStatus('saved')
    } catch (err) {
      setError(errorText(err, 'Não foi possível mudar a capa. Use JPG, PNG ou WEBP de até 10 MB.'))
    } finally {
      setSaving(false)
    }
  }

  if (!data || !appearance) {
    return error ? <Tip tone="bad" title="Não deu certo">{error}</Tip> : <p className="py-8 text-[14px] text-[var(--muted)]">Carregando o catálogo…</p>
  }

  const colorsDirty =
    appearance.brand !== data.shop.color_default || appearance.background !== data.shop.color_background
  const previewShop = { ...data.shop, color_default: appearance.brand, color_background: appearance.background }
  const deletingCategory = data.categories.find((entry) => entry.id === deleting)

  let previewProduct: PreviewProduct | null = null
  if (selected) {
    const { product, draft } = selected
    previewProduct = {
      id: product.product_id,
      name: draft.name.trim() || product.product_name,
      description: draft.description.trim() || product.product_description,
      price: parseMoney(draft.price) ?? 0,
      active: draft.active,
      images: product.images,
      complements: draft.complements.map((group) => {
        const record = product.complements.find((entry) => entry.id === group.id)
        const template = record?.complement_template ?? record?.complementTemplate
        const options = group.templateId
          ? ((template?.options ?? []) as {
              id: string
              description: string
              sale_value?: number | string | null
              status?: boolean | null
              image_url?: string | null
            }[])
              .filter((option) => option.status !== false)
              .map((option) => ({
                key: option.id,
                description: option.description,
                price: Number(option.sale_value) || 0,
                imageUrl: option.image_url ?? null,
              }))
          : group.options
              .filter((option) => option.active)
              .map((option) => ({
                key: option.key,
                description: option.description,
                price: parseMoney(option.price) ?? 0,
                imageUrl: option.imageUrl,
              }))
        const minimum = Number(group.minimum) || 0
        return {
          key: group.key,
          name: group.name,
          minimum: group.required ? Math.max(minimum, 1) : minimum,
          maximum: Number(group.maximum) || 0,
          options,
        }
      }),
    }
  }

  const tabButton = (active: boolean) =>
    `rounded-lg px-4 py-2 text-[13.5px] font-bold transition ${active ? 'bg-[var(--blue-500)] text-white' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'}`

  return (
    <div className="flex flex-col gap-4">
      {!data.shop.is_active && (
        <Tip tone="warn" title="Seu catálogo ainda não está no ar">
          Você pode montar tudo aqui. Para os clientes verem, ligue "Loja ativa" em <strong>Configurações → Loja Online</strong>.
        </Tip>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,390px)]">
        <div ref={editorTop} className={`min-w-0 scroll-mt-4 flex-col gap-4 pb-16 lg:flex lg:pb-0 ${mobileView === 'preview' ? 'hidden' : 'flex'}`}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-xl bg-[var(--surface)] p-1 ring-1 ring-[var(--border)]">
              <button type="button" onClick={() => setTab('products')} className={tabButton(tab === 'products')}>
                Produtos
              </button>
              <button type="button" onClick={() => guard(() => { closeProduct(); setTab('appearance') })} className={tabButton(tab === 'appearance')}>
                Cores e capa
              </button>
            </div>
            <span aria-live="polite" className="text-[12.5px] font-semibold text-[var(--muted)]">
              {status === 'saving' ? 'Salvando…' : status === 'saved' ? 'Salvo' : ''}
            </span>
            {data.shop.is_active && data.shop.link_url && (
              <a
                href={`${PUBLIC_URL}/${data.shop.link_url}`}
                target="_blank"
                rel="noreferrer"
                className="ml-auto flex items-center gap-1.5 text-[13px] font-bold text-[var(--blue-700)] hover:underline"
              >
                Abrir meu catálogo
                <ArrowUpRightIcon className="h-4 w-4" />
              </a>
            )}
          </div>
          {error && <Tip tone="bad">{error}</Tip>}
          {tab === 'appearance' ? (
            <AppearancePanel
              draft={appearance}
              bannerUrl={data.shop.banner_url}
              dirty={colorsDirty}
              busy={saving}
              onChange={(patch) => setAppearance({ ...appearance, ...patch })}
              onSave={() => void saveColors()}
              onUndo={() => setAppearance(appearanceOf(data))}
              onUploadBanner={(file) =>
                void changeBanner(async () => (await uploadCatalogBanner(token, company.id, file)).banner_url)
              }
              onDeleteBanner={() =>
                void changeBanner(async () => {
                  await deleteCatalogBanner(token, company.id)
                  return null
                })
              }
            />
          ) : selected ? (
            <ProductEditor
              key={selected.product.product_id}
              product={selected.product}
              draft={selected.draft}
              categories={data.categories}
              token={token}
              dirty={dirty}
              saving={saving}
              busyPhotos={busyPhotos}
              error={productError}
              onChange={changeDraft}
              onSave={() => void saveProduct()}
              onBack={() => guard(closeProduct)}
              onUpload={(files) =>
                void changePhotos(async (productId) => {
                  for (const file of files) await uploadOwnMenuImage(token, company.id, productId, file)
                })
              }
              onDeleteImage={(imageId) =>
                void changePhotos((productId) => deleteOwnMenuImage(token, company.id, productId, imageId))
              }
              onMakeCover={(imageId) =>
                void changePhotos((productId) => reorderEditorImages(token, company.id, productId, [imageId]))
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
                  <SearchIcon className="h-4 w-4 flex-none text-[var(--muted)]" />
                  <input
                    type="text"
                    placeholder="Procurar por nome ou código"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="w-full min-w-0 bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-semibold text-[var(--ink-soft)]">Ordem dos produtos</span>
                  <Select value={data.shop.product_sort} onChange={(value) => changeSort(value as ProductSort)} className="w-[150px]">
                    <option value="name">Por nome</option>
                    <option value="code">Por código</option>
                    <option value="manual">Minha ordem</option>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={() => setAdding({ categoryId: null })} className={`${buttonPrimary} !px-4 !py-2.5 !text-[13.5px]`}>
                  <PlusIcon className="h-4 w-4" />
                  Adicionar produto
                </button>
                {newCategory === null ? (
                  <button type="button" onClick={() => setNewCategory('')} className={`${buttonSecondary} !px-4 !py-2.5 !text-[13.5px]`}>
                    <PlusIcon className="h-4 w-4" />
                    Nova categoria
                  </button>
                ) : (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault()
                      void createCategory()
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      autoFocus
                      value={newCategory}
                      maxLength={100}
                      placeholder="Ex.: Bebidas"
                      aria-label="Nome da categoria nova"
                      onChange={(event) => setNewCategory(event.target.value)}
                      onKeyDown={(event) => event.key === 'Escape' && setNewCategory(null)}
                      className="w-[180px] rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-[13.5px] text-[var(--ink)] ring-1 ring-[var(--blue-300)] focus:outline-none"
                    />
                    <button type="submit" className="rounded-xl px-3 py-2 text-[13.5px] font-bold text-[var(--blue-700)] hover:bg-[var(--blue-100)]">
                      Criar
                    </button>
                  </form>
                )}
              </div>

              <p className="text-[12.5px] text-[var(--ink-soft)]">
                Segure nos pontinhos e arraste para mudar a ordem ou levar um produto para outra categoria. Toque no produto
                para editar.
              </p>

              {groups.length === 0 ? (
                <Tip title="Seu catálogo está vazio">Toque em "Adicionar produto" para começar.</Tip>
              ) : (
                <CatalogList
                  groups={groups}
                  search={search}
                  openCategories={openCategories}
                  onToggleCategory={(key) =>
                    setOpenCategories((current) => {
                      const next = new Set(current)
                      if (!next.delete(key)) next.add(key)
                      return next
                    })
                  }
                  onPickProduct={pickProduct}
                  onToggleActive={toggleActive}
                  onReorderCategories={reorderCategories}
                  onDropProduct={dropProduct}
                  onRenameCategory={renameCategory}
                  onDeleteCategory={setDeleting}
                  onAddProduct={(categoryId) => setAdding({ categoryId })}
                />
              )}
            </div>
          )}
        </div>

        <aside className={`lg:sticky lg:top-4 lg:block ${mobileView === 'edit' ? 'hidden' : ''}`}>
          <p className="mb-2 text-center text-[12.5px] font-semibold text-[var(--ink-soft)]">
            {selected ? 'Assim o cliente vê este produto' : 'Toque em um produto para editar'}
          </p>
          <CatalogPreview
            shop={previewShop}
            groups={groups}
            product={previewProduct}
            onPickProduct={pickProduct}
            onPickCategory={pickCategory}
            onPickHeader={() => {
              setTab('appearance')
              setMobileView('edit')
            }}
            onCloseProduct={() => guard(closeProduct)}
          />
        </aside>
      </div>

      <button
        type="button"
        onClick={() => setMobileView(mobileView === 'edit' ? 'preview' : 'edit')}
        className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--ink)] px-5 py-3 text-[13.5px] font-bold text-[var(--surface)] shadow-lg lg:hidden"
      >
        {mobileView === 'edit' ? <EyeIcon className="h-4 w-4" /> : <PencilIcon className="h-4 w-4" />}
        {mobileView === 'edit' ? 'Ver como fica' : 'Voltar a editar'}
      </button>

      {adding && (
        <AddProductDialog
          token={token}
          companyId={company.id}
          categoryName={data.categories.find((entry) => entry.id === adding.categoryId)?.name ?? null}
          onClose={() => setAdding(null)}
          onAdd={({ productId, price }) => addProduct(productId, price)}
          onCreate={async ({ name, price }) => {
            const created = await createProduct(token, {
              company_id: company.id,
              role: 0,
              name,
              sale_value: price,
              unit: 'UN',
            })
            await addProduct(created.id, price)
            setAdding(null)
            await openProduct(created.id)
          }}
        />
      )}

      <ConfirmDialog
        open={leaving !== null}
        title="Sair sem salvar?"
        message="As mudanças que você fez neste produto serão perdidas."
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar editando"
        onConfirm={() => {
          const action = leaving
          setLeaving(null)
          action?.run()
        }}
        onCancel={() => setLeaving(null)}
      />
      <ConfirmDialog
        open={deletingCategory !== undefined}
        title={`Apagar a categoria "${deletingCategory?.name ?? ''}"?`}
        message={'Os produtos dela não são apagados: os que não estiverem em outra categoria vão para "Outros".\nA categoria some do sistema todo, não só do catálogo.'}
        confirmLabel="Apagar categoria"
        onConfirm={confirmDeleteCategory}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
