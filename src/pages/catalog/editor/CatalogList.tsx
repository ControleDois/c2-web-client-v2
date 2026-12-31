import { memo, useState, type ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  BoxIcon,
  ChevronDownIcon,
  EyeIcon,
  EyeOffIcon,
  GripIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from '../../../components/icons'
import { groupKey, type CatalogGroup, type EditorProduct } from '../../../lib/catalogEditor'
import { formatCurrency } from '../../../lib/format'

export interface ProductDrop {
  productId: string
  fromCategoryId: string | null
  toCategoryId: string | null
  // Lista completa da categoria de destino, já com o produto no lugar novo.
  ids: string[]
}

interface CatalogListProps {
  groups: CatalogGroup[]
  search: string
  openCategories: Set<string>
  onToggleCategory: (key: string) => void
  onPickProduct: (productId: string) => void
  onToggleActive: (product: EditorProduct) => void
  onReorderCategories: (ids: string[]) => void
  onDropProduct: (drop: ProductDrop) => void
  onRenameCategory: (id: string, name: string) => void
  onDeleteCategory: (id: string) => void
  onAddProduct: (categoryId: string | null) => void
}

const PAGE = 60

type DragData =
  | { type: 'category'; id: string }
  | { type: 'product'; categoryId: string | null; product: EditorProduct }
  | { type: 'header'; categoryId: string | null }

const dataOf = (entry: { data: { current?: unknown } } | null | undefined) => entry?.data.current as DragData | undefined

// Categoria só troca de lugar com categoria (medindo pelo cabeçalho, porque uma aberta é bem mais alta que uma
// fechada); produto cai em cima de outro produto ou do cabeçalho de uma categoria.
const collision: CollisionDetection = (args) => {
  const active = dataOf(args.active)
  const only = (type: DragData['type']) => args.droppableContainers.filter((entry) => dataOf(entry)?.type === type)

  if (active?.type === 'category') {
    const headers = only('header').filter((entry) => (dataOf(entry) as { categoryId: string | null }).categoryId)
    return closestCenter({ ...args, droppableContainers: headers }).map((hit) => ({
      ...hit,
      id: String(hit.id).replace(/^h:/, 'c:'),
    }))
  }
  const targets = [...only('product'), ...only('header')]
  const within = pointerWithin({ ...args, droppableContainers: targets })
  return within.length ? within : closestCenter({ ...args, droppableContainers: targets })
}

export function CatalogList(props: CatalogListProps) {
  const { groups, search, onReorderCategories, onDropProduct } = props
  const [dragging, setDragging] = useState<DragData | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const term = search.trim().toLocaleLowerCase('pt-BR')
  if (term) {
    const found = new Map<string, EditorProduct>()
    for (const group of groups) {
      for (const product of group.products) {
        if (product.name.toLocaleLowerCase('pt-BR').includes(term) || String(product.code ?? '') === term) {
          found.set(product.product_id, product)
        }
      }
    }
    const matches = [...found.values()]
    return (
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {matches.length === 0 && (
          <p className="px-4 py-10 text-center text-[13.5px] text-[var(--muted)]">
            Nenhum produto do catálogo com esse nome. Use "Adicionar produto" para trazer um do cadastro.
          </p>
        )}
        {matches.slice(0, PAGE).map((product) => (
          <ProductRow
            key={product.product_id}
            product={product}
            onPick={props.onPickProduct}
            onToggleActive={props.onToggleActive}
          />
        ))}
      </div>
    )
  }

  const categoryIds = groups.flatMap((group) => (group.id ? [group.id] : []))

  function handleDragEnd({ active, over }: DragEndEvent) {
    setDragging(null)
    const source = dataOf(active)
    const target = dataOf(over)
    if (!source || !target) return

    if (source.type === 'category' && target.type === 'category') {
      const from = categoryIds.indexOf(source.id)
      const to = categoryIds.indexOf(target.id)
      if (from !== to && from >= 0 && to >= 0) onReorderCategories(arrayMove(categoryIds, from, to))
      return
    }
    if (source.type !== 'product' || target.type === 'category') return

    const group = groups.find((entry) => entry.id === target.categoryId)
    if (!group) return
    const productId = source.product.product_id
    const ids = group.products.map((product) => product.product_id)
    const sameCategory = source.categoryId === target.categoryId

    if (target.type === 'header') {
      if (sameCategory) return
      onDropProduct({
        productId,
        fromCategoryId: source.categoryId,
        toCategoryId: target.categoryId,
        ids: [...ids.filter((id) => id !== productId), productId],
      })
      return
    }

    const to = ids.indexOf(target.product.product_id)
    if (sameCategory) {
      const from = ids.indexOf(productId)
      if (from === to) return
      onDropProduct({
        productId,
        fromCategoryId: source.categoryId,
        toCategoryId: target.categoryId,
        ids: arrayMove(ids, from, to),
      })
      return
    }
    const next = ids.filter((id) => id !== productId)
    next.splice(next.indexOf(target.product.product_id), 0, productId)
    onDropProduct({ productId, fromCategoryId: source.categoryId, toCategoryId: target.categoryId, ids: next })
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={({ active }: DragStartEvent) => setDragging(dataOf(active) ?? null)}
      onDragCancel={() => setDragging(null)}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={categoryIds.map((id) => `c:${id}`)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2.5">
          {groups.map((group) => (
            <CategoryBlock key={groupKey(group.id)} group={group} dragging={dragging} {...props} />
          ))}
        </div>
      </SortableContext>
      <DragOverlay>
        {dragging?.type === 'category' && (
          <p className="rounded-2xl bg-[var(--surface)] px-4 py-3.5 text-[14.5px] font-bold text-[var(--ink)] shadow-xl ring-2 ring-[var(--blue-500)]">
            {groups.find((group) => group.id === dragging.id)?.name}
          </p>
        )}
        {dragging?.type === 'product' && (
          <div className="flex items-center gap-3 rounded-xl bg-[var(--surface)] px-3 py-2.5 shadow-xl ring-2 ring-[var(--blue-500)]">
            <Cover product={dragging.product} />
            <p className="truncate text-[13.5px] font-bold text-[var(--ink)]">{dragging.product.name}</p>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

const iconButton =
  'flex h-8 w-8 flex-none items-center justify-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--page)] hover:text-[var(--ink)]'
const grip =
  'flex h-9 w-7 flex-none cursor-grab touch-none items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)] active:cursor-grabbing'

function CategoryBlock({
  group,
  dragging,
  openCategories,
  onToggleCategory,
  onRenameCategory,
  onDeleteCategory,
  onAddProduct,
  onPickProduct,
  onToggleActive,
}: CatalogListProps & { group: CatalogGroup; dragging: DragData | null }) {
  const key = groupKey(group.id)
  const open = openCategories.has(key)
  const [limit, setLimit] = useState(PAGE)
  const [editing, setEditing] = useState<string | null>(null)

  const sortable = useSortable({
    id: `c:${key}`,
    disabled: group.id === null,
    data: { type: 'category', id: key } satisfies DragData,
  })
  const header = useDroppable({
    id: `h:${key}`,
    data: { type: 'header', categoryId: group.id } satisfies DragData,
  })
  const receiving = header.isOver && dragging?.type === 'product' && dragging.categoryId !== group.id
  const shown = group.products.slice(0, limit)

  function commitName() {
    const name = editing?.trim()
    if (group.id && name && name !== group.name) onRenameCategory(group.id, name)
    setEditing(null)
  }

  return (
    <section
      ref={sortable.setNodeRef}
      data-editor-category={key}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      className={`scroll-mt-4 rounded-2xl border bg-[var(--surface)] ${
        receiving ? 'border-[var(--blue-500)] ring-2 ring-[var(--blue-300)]' : 'border-[var(--border)]'
      } ${sortable.isDragging ? 'opacity-40' : ''}`}
    >
      <div ref={header.setNodeRef} className="flex items-center gap-1 px-2 py-2">
        {group.id ? (
          <button
            type="button"
            ref={sortable.setActivatorNodeRef}
            {...sortable.attributes}
            {...sortable.listeners}
            aria-label={`Arrastar a categoria ${group.name}`}
            title="Segure e arraste para mudar a ordem"
            className={grip}
          >
            <GripIcon className="h-4 w-4" />
          </button>
        ) : (
          <span className="w-7 flex-none" />
        )}

        {editing !== null ? (
          <input
            autoFocus
            value={editing}
            maxLength={100}
            aria-label="Nome da categoria"
            onChange={(event) => setEditing(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitName()
              if (event.key === 'Escape') setEditing(null)
            }}
            className="min-w-0 flex-1 rounded-lg bg-[var(--page)] px-3 py-1.5 text-[14.5px] font-bold text-[var(--ink)] ring-1 ring-[var(--blue-300)] focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => onToggleCategory(key)}
            aria-expanded={open}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1.5 text-left"
          >
            <span className="truncate text-[14.5px] font-bold text-[var(--ink)]">{group.name}</span>
            <span className="flex-none text-[12px] font-semibold text-[var(--muted)]">
              {group.products.length === 0
                ? 'vazia'
                : `${group.products.length} ${group.products.length === 1 ? 'produto' : 'produtos'}`}
            </span>
          </button>
        )}

        {group.id && editing === null && (
          <>
            <button type="button" onClick={() => setEditing(group.name)} aria-label={`Mudar o nome de ${group.name}`} title="Mudar o nome" className={iconButton}>
              <PencilIcon className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => onDeleteCategory(group.id!)} aria-label={`Apagar ${group.name}`} title="Apagar categoria" className={iconButton}>
              <TrashIcon className="h-4 w-4" />
            </button>
          </>
        )}
        <button type="button" onClick={() => onToggleCategory(key)} aria-label={open ? 'Fechar categoria' : 'Abrir categoria'} className={iconButton}>
          <ChevronDownIcon className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="border-t border-[var(--border)] pb-1.5">
          <SortableContext
            items={shown.map((product) => `p:${key}:${product.product_id}`)}
            strategy={verticalListSortingStrategy}
          >
            {shown.map((product) => (
              <SortableProduct
                key={product.product_id}
                product={product}
                categoryId={group.id}
                onPick={onPickProduct}
                onToggleActive={onToggleActive}
              />
            ))}
          </SortableContext>
          {group.products.length > limit && (
            <button
              type="button"
              onClick={() => setLimit(limit + PAGE)}
              className="w-full py-2.5 text-[13px] font-bold text-[var(--blue-700)] hover:underline"
            >
              Mostrar mais ({group.products.length - limit})
            </button>
          )}
          {group.id && (
            <button
              type="button"
              onClick={() => onAddProduct(group.id)}
              className="mx-2 mt-1 flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-bold text-[var(--blue-700)] hover:bg-[var(--blue-100)]"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Adicionar produto aqui
            </button>
          )}
        </div>
      )}
    </section>
  )
}

interface RowProps {
  product: EditorProduct
  onPick: (productId: string) => void
  onToggleActive: (product: EditorProduct) => void
}

function SortableProduct({ categoryId, ...row }: RowProps & { categoryId: string | null }) {
  const sortable = useSortable({
    id: `p:${groupKey(categoryId)}:${row.product.product_id}`,
    data: { type: 'product', categoryId, product: row.product } satisfies DragData,
  })
  return (
    <div
      ref={sortable.setNodeRef}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      className={sortable.isDragging ? 'opacity-40' : ''}
    >
      <ProductRow
        {...row}
        handle={
          <button
            type="button"
            ref={sortable.setActivatorNodeRef}
            {...sortable.attributes}
            {...sortable.listeners}
            aria-label={`Arrastar ${row.product.name}`}
            title="Segure e arraste para mudar a ordem ou a categoria"
            className={grip}
          >
            <GripIcon className="h-4 w-4" />
          </button>
        }
      />
    </div>
  )
}

const ProductRow = memo(function ProductRow({ product, onPick, onToggleActive, handle }: RowProps & { handle?: ReactNode }) {
  return (
    <div className="flex items-center gap-1 px-2 py-1 hover:bg-[var(--blue-50)]">
      {handle}
      <button type="button" onClick={() => onPick(product.product_id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1 text-left">
        <Cover product={product} faded={!product.active} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[13.5px] font-bold ${product.active ? 'text-[var(--ink)]' : 'text-[var(--muted)]'}`}>
            {product.name}
          </span>
          <span className="block truncate text-[12px] text-[var(--muted)]">
            {product.code !== null && `#${product.code}`}
            {product.complement_count > 0 && ` · ${product.complement_count} ${product.complement_count === 1 ? 'grupo' : 'grupos'} de complementos`}
            {!product.active && ' · pausado'}
          </span>
        </span>
        <span className="flex-none text-[13.5px] font-bold text-[var(--ink)]">{formatCurrency(product.price)}</span>
      </button>
      <button
        type="button"
        onClick={() => onToggleActive(product)}
        aria-pressed={product.active}
        aria-label={product.active ? `Pausar ${product.name}` : `Mostrar ${product.name} no catálogo`}
        title={product.active ? 'No catálogo. Toque para pausar.' : 'Pausado. Toque para mostrar.'}
        className={`${iconButton} ${product.active ? '!text-[var(--green-600)]' : ''}`}
      >
        {product.active ? <EyeIcon className="h-4 w-4" /> : <EyeOffIcon className="h-4 w-4" />}
      </button>
    </div>
  )
})

function Cover({ product, faded = false }: { product: EditorProduct; faded?: boolean }) {
  const cover = product.images[0]?.url
  return cover ? (
    <img src={cover} alt="" loading="lazy" className={`h-10 w-10 flex-none rounded-lg object-cover ${faded ? 'opacity-50' : ''}`} />
  ) : (
    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-[var(--page)] text-[var(--muted)]">
      <BoxIcon className="h-4 w-4" />
    </span>
  )
}
