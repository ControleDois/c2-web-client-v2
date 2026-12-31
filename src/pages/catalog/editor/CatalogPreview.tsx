import { useEffect, useRef, type CSSProperties } from 'react'
import { CameraIcon, ClockIcon, CloseIcon, PencilIcon, SearchIcon, TruckIcon } from '../../../components/icons'
import type { CatalogGroup, EditorProduct, EditorShop } from '../../../lib/catalogEditor'
import { catalogTheme } from '../../../lib/catalogTheme'
import { formatCurrency } from '../../../lib/format'

export interface PreviewComplement {
  key: string
  name: string
  minimum: number
  maximum: number
  options: { key: string; description: string; price: number; imageUrl: string | null }[]
}

export interface PreviewProduct {
  id: string
  name: string
  description: string
  price: number
  active: boolean
  images: { id: string; url: string }[]
  complements: PreviewComplement[]
}

interface CatalogPreviewProps {
  shop: EditorShop
  groups: CatalogGroup[]
  product: PreviewProduct | null
  onPickProduct: (productId: string) => void
  onPickCategory: (categoryId: string | null) => void
  onPickHeader: () => void
  onCloseProduct: () => void
}

// Cardápio em loja grande tem milhares de itens; o preview mostra o começo de cada categoria.
const MAX_PER_CATEGORY = 30

// As cores claras do cardápio público ficam fixas aqui: o preview não pode mudar com o tema escuro do painel.
const LIGHT: Record<string, string> = {
  '--brand': '#1478c4',
  '--on-brand': '#ffffff',
  '--ink': '#1f2328',
  '--ink-soft': '#555d66',
  '--muted': '#8a929b',
  '--page': '#f5f5f6',
  '--surface': '#ffffff',
  '--border': 'rgba(31, 35, 40, 0.1)',
  '--green': '#1f8f4e',
  '--red': '#c23b3b',
  'color-scheme': 'light',
}

function groupHint(group: PreviewComplement): string {
  if (group.minimum > 0 && group.minimum === group.maximum) {
    return `Escolha ${group.minimum} ${group.minimum === 1 ? 'opção' : 'opções'}`
  }
  if (group.minimum > 0) return `Escolha no mínimo ${group.minimum}`
  if (group.maximum > 0) return `Escolha até ${group.maximum}`
  return 'Opcional'
}

const editHint =
  'pointer-events-none absolute flex items-center justify-center rounded-full bg-[var(--brand)] text-[var(--on-brand)] opacity-0 shadow transition group-hover:opacity-100 group-focus-visible:opacity-100'

export function CatalogPreview({
  shop,
  groups,
  product,
  onPickProduct,
  onPickCategory,
  onPickHeader,
  onCloseProduct,
}: CatalogPreviewProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const visible = groups
    .map((group) => ({ ...group, products: group.products.filter((entry) => entry.active) }))
    .filter((group) => group.products.length > 0)

  useEffect(() => {
    sheet.current?.scrollTo({ top: 0 })
  }, [product?.id])

  const { 'color-scheme': colorScheme, ...vars } = {
    ...LIGHT,
    ...catalogTheme(shop.color_default, shop.color_background),
  }
  const style = { ...vars, colorScheme } as CSSProperties

  function scrollTo(categoryId: string | null) {
    const container = scroller.current
    const target = container?.querySelector<HTMLElement>(`[data-preview-category="${categoryId ?? ''}"]`)
    if (container && target) container.scrollTo({ top: target.offsetTop - 104, behavior: 'smooth' })
  }

  return (
    <div
      style={style}
      aria-label="Prévia do catálogo"
      className="relative mx-auto h-[min(760px,calc(100vh-120px))] min-h-[480px] w-full max-w-[390px] overflow-hidden rounded-[34px] border-[9px] border-[#1b2027] bg-[var(--page)] text-[var(--ink)] shadow-[0_24px_48px_-24px_rgba(16,24,31,0.45)]"
    >
      <div ref={scroller} className="relative h-full overflow-y-auto overscroll-contain" inert={product !== null}>
        <button type="button" onClick={onPickHeader} className="group relative block w-full bg-[var(--surface)] text-left">
          <span className="block h-28 w-full bg-[var(--brand)]">
            {shop.banner_url && <img src={shop.banner_url} alt="" className="h-full w-full object-cover" />}
          </span>
          <span className={`${editHint} top-3 right-3 gap-1.5 px-3 py-1.5 text-[12px] font-bold`}>
            <PencilIcon className="h-3.5 w-3.5" />
            Mudar cores e capa
          </span>
          <span className="block px-4 pt-3.5 pb-4">
            <span className="flex items-start justify-between gap-3">
              <span className="text-[19px] leading-tight font-extrabold">{shop.name}</span>
              <span
                className="mt-0.5 flex-none rounded-full px-2.5 py-0.5 text-[11.5px] font-bold"
                style={{
                  background: shop.is_open_now ? 'rgba(31,143,78,0.14)' : 'rgba(194,59,59,0.14)',
                  color: shop.is_open_now ? 'var(--green)' : 'var(--red)',
                }}
              >
                {shop.is_open_now ? 'Aberto' : 'Fechado'}
              </span>
            </span>
            <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[var(--ink-soft)]">
              <span className="flex items-center gap-1.5">
                <TruckIcon className="h-4 w-4 text-[var(--brand)]" />
                {shop.delivery_fee > 0 ? formatCurrency(shop.delivery_fee) : 'Entrega grátis'}
              </span>
              {shop.estimated_delivery_minutes ? (
                <span className="flex items-center gap-1.5">
                  <ClockIcon className="h-4 w-4 text-[var(--brand)]" />
                  {shop.estimated_delivery_minutes} min
                </span>
              ) : null}
            </span>
          </span>
        </button>

        <div className="sticky top-0 z-10 border-y border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-4 mt-3 flex items-center gap-2 rounded-full bg-[var(--page)] px-3.5 py-2 text-[13px] text-[var(--muted)]">
            <SearchIcon className="h-4 w-4" />
            Buscar no cardápio
          </div>
          <div className="flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none]">
            {visible.map((group, index) => (
              <button
                key={group.id ?? 'none'}
                type="button"
                onClick={() => scrollTo(group.id)}
                className={`flex-none rounded-full px-3.5 py-1.5 text-[12.5px] font-bold whitespace-nowrap ${
                  index === 0 ? 'bg-[var(--brand)] text-[var(--on-brand)]' : 'bg-[var(--page)] text-[var(--ink-soft)]'
                }`}
              >
                {group.name}
              </button>
            ))}
          </div>
        </div>

        <div className="px-4 pb-10">
          {visible.length === 0 && (
            <p className="py-14 text-center text-[13.5px] text-[var(--ink-soft)]">
              Os produtos que você ligar aparecem aqui, do jeito que o cliente vê.
            </p>
          )}
          {visible.map((group) => (
            <section key={group.id ?? 'none'} data-preview-category={group.id ?? ''} className="pt-5">
              <button
                type="button"
                onClick={() => onPickCategory(group.id)}
                className="group relative mb-2.5 block rounded-lg pr-9 text-left text-[16px] font-extrabold"
              >
                {group.name}
                <span className={`${editHint} top-0 right-0 h-6 w-6`}>
                  <PencilIcon className="h-3 w-3" />
                </span>
              </button>
              <div className="flex flex-col gap-2.5">
                {group.products.slice(0, MAX_PER_CATEGORY).map((entry) => (
                  <PreviewCard key={entry.product_id} product={entry} onPick={() => onPickProduct(entry.product_id)} />
                ))}
              </div>
              {group.products.length > MAX_PER_CATEGORY && (
                <p className="pt-3 text-center text-[12px] text-[var(--ink-soft)]">
                  e mais {group.products.length - MAX_PER_CATEGORY} produtos nesta categoria
                </p>
              )}
            </section>
          ))}
        </div>
      </div>

      {product && (
        <div ref={sheet} className="absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-[var(--surface)] pb-20">
          <PreviewSheet product={product} onClose={onCloseProduct} />
        </div>
      )}
      {product && (
        <div className="absolute inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex h-11 items-center justify-between rounded-full bg-[var(--brand)] px-5 text-[13.5px] font-bold text-[var(--on-brand)]">
            <span>Adicionar</span>
            <span>{formatCurrency(product.price)}</span>
          </div>
        </div>
      )}
    </div>
  )
}

function PreviewCard({ product, onPick }: { product: EditorProduct; onPick: () => void }) {
  const cover = product.images[0]?.url
  const description = product.description || product.product_description
  return (
    <button
      type="button"
      onClick={onPick}
      className="group relative flex w-full items-stretch gap-3 rounded-2xl bg-[var(--surface)] p-3 text-left ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--brand)]"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-[14px] leading-snug font-bold">{product.name}</span>
        {description && (
          <span className="mt-1 line-clamp-2 text-[12px] leading-snug text-[var(--ink-soft)]">{description}</span>
        )}
        <span className="mt-auto pt-2 text-[13.5px] font-extrabold">
          {product.complement_count > 0 && (
            <span className="mr-1 text-[11px] font-semibold text-[var(--muted)]">a partir de</span>
          )}
          {formatCurrency(product.price)}
        </span>
      </span>
      <span className="flex h-20 w-20 flex-none items-center justify-center overflow-hidden rounded-xl bg-[var(--page)] text-[var(--muted)]">
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <CameraIcon className="h-6 w-6 opacity-60" />
        )}
      </span>
      <span className={`${editHint} top-2 right-2 h-7 w-7`}>
        <PencilIcon className="h-3.5 w-3.5" />
      </span>
    </button>
  )
}

function PreviewSheet({ product, onClose }: { product: PreviewProduct; onClose: () => void }) {
  const cover = product.images[0]?.url
  return (
    <>
      <div className="relative aspect-[16/10] w-full bg-[var(--page)]">
        {cover ? (
          <img src={cover} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center text-[var(--muted)]">
            <CameraIcon className="h-10 w-10 opacity-50" />
          </span>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Voltar para o catálogo"
          className="absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] shadow"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
        {!product.active && (
          <span className="absolute right-3 bottom-3 rounded-full bg-[#1f2328] px-3 py-1 text-[11.5px] font-bold text-white">
            Pausado: o cliente não vê
          </span>
        )}
      </div>
      {product.images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3">
          {product.images.map((image) => (
            <img key={image.id} src={image.url} alt="" className="h-12 w-12 flex-none rounded-lg object-cover" />
          ))}
        </div>
      )}
      <div className="px-5 pt-4 pb-5">
        <p className="text-[18px] leading-tight font-extrabold break-words">{product.name || 'Sem nome'}</p>
        {product.description && (
          <p className="mt-1.5 text-[13px] leading-relaxed break-words whitespace-pre-line text-[var(--ink-soft)]">
            {product.description}
          </p>
        )}
        <p className="mt-2 text-[15.5px] font-extrabold">{formatCurrency(product.price)}</p>

        {product.complements.map((group) => (
          <section key={group.key} className="mt-5">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--page)] px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold break-words">{group.name || 'Grupo sem nome'}</p>
                <p className="text-[11.5px] text-[var(--ink-soft)]">{groupHint(group)}</p>
              </div>
              {group.minimum > 0 && (
                <span className="flex-none rounded-full bg-[var(--border)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--ink-soft)]">
                  Obrigatório
                </span>
              )}
            </div>
            <ul className="divide-y divide-[var(--border)]">
              {group.options.map((option) => (
                <li key={option.key} className="flex items-center gap-3 py-2.5">
                  {option.imageUrl && (
                    <img src={option.imageUrl} alt="" className="h-10 w-10 flex-none rounded-lg object-cover" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold break-words">{option.description || 'Sem nome'}</span>
                    {option.price > 0 && (
                      <span className="block text-[12px] text-[var(--ink-soft)]">+ {formatCurrency(option.price)}</span>
                    )}
                  </span>
                  <span className="h-5 w-5 flex-none rounded-full border-2 border-[var(--border)]" />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
