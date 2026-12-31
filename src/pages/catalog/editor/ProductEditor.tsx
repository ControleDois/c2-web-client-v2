import { useRef, useState } from 'react'
import {
  CameraIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  DollarSignIcon,
  TagIcon,
  TrashIcon,
} from '../../../components/icons'
import { Tip, buttonPrimary, buttonSecondary, inputClass } from '../../../components/ifood/ui'
import { MoneyField } from '../../../components/form/MoneyField'
import { TextField } from '../../../components/form/TextField'
import { ComplementsEditor, type ComplementGroupDraft } from '../../../components/product/ComplementsEditor'
import type { EditorCategory, EditorProductDetails } from '../../../lib/catalogEditor'
import { formatCurrency } from '../../../lib/format'

export interface ProductDraft {
  active: boolean
  name: string
  description: string
  price: string
  categoryIds: string[]
  complements: ComplementGroupDraft[]
}

interface ProductEditorProps {
  product: EditorProductDetails
  draft: ProductDraft
  categories: EditorCategory[]
  token: string
  dirty: boolean
  saving: boolean
  busyPhotos: boolean
  error: string | null
  onChange: (patch: Partial<ProductDraft>) => void
  onSave: () => void
  onBack: () => void
  onUpload: (files: File[]) => void
  onDeleteImage: (imageId: string) => void
  onMakeCover: (imageId: string) => void
}

export function ProductEditor({
  product,
  draft,
  categories,
  token,
  dirty,
  saving,
  busyPhotos,
  error,
  onChange,
  onSave,
  onBack,
  onUpload,
  onDeleteImage,
  onMakeCover,
}: ProductEditorProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [showComplements, setShowComplements] = useState(draft.complements.length > 0)

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-3">
        <button type="button" onClick={onBack} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-bold text-[var(--blue-700)] hover:bg-[var(--blue-100)]">
          <ChevronLeftIcon className="h-4 w-4" />
          Voltar
        </button>
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold text-[var(--ink)]">{product.name}</h2>
      </div>

      <div className="flex flex-col gap-5 p-4 sm:p-5">
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-[var(--page)] px-4 py-3">
          <span>
            <span className="block text-[14px] font-bold text-[var(--ink)]">Mostrar no catálogo</span>
            <span className="block text-[12.5px] text-[var(--ink-soft)]">Desligado, o produto fica pausado e o cliente não vê.</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={draft.active}
            onChange={(event) => onChange({ active: event.target.checked })}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className={`relative h-6 w-11 flex-none rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--blue-300)] ${draft.active ? 'bg-[var(--green-600)]' : 'bg-[var(--muted)]'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${draft.active ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </label>

        <div>
          <p className="mb-2 text-[12px] font-semibold text-[var(--ink-soft)]">Fotos (até 8). A primeira é a capa.</p>
          <div className="flex flex-wrap gap-2.5">
            {product.images.map((image, index) => (
              <div key={image.id} className="relative">
                <img src={image.url} alt="" className="h-20 w-20 rounded-xl object-cover" />
                <button
                  type="button"
                  disabled={busyPhotos}
                  onClick={() => onDeleteImage(image.id)}
                  aria-label="Remover foto"
                  className="absolute -top-1.5 -right-1.5 rounded-full bg-[var(--surface)] p-1.5 text-[var(--red-500)] shadow ring-1 ring-[var(--border)]"
                >
                  <TrashIcon className="h-3 w-3" />
                </button>
                {index > 0 ? (
                  <button
                    type="button"
                    disabled={busyPhotos}
                    onClick={() => onMakeCover(image.id)}
                    className="mt-1 block w-full text-center text-[11.5px] font-bold text-[var(--blue-700)] hover:underline"
                  >
                    Usar de capa
                  </button>
                ) : (
                  <span className="mt-1 block text-center text-[11.5px] font-semibold text-[var(--muted)]">Capa</span>
                )}
              </div>
            ))}
            {product.images.length < 8 && (
              <button
                type="button"
                disabled={busyPhotos}
                onClick={() => fileInput.current?.click()}
                className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--blue-300)] text-[11.5px] font-bold text-[var(--blue-700)] hover:bg-[var(--blue-100)] disabled:opacity-60"
              >
                <CameraIcon className="h-5 w-5" />
                {busyPhotos ? 'Aguarde…' : 'Adicionar'}
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(event) => {
                const files = Array.from(event.target.files ?? [])
                event.target.value = ''
                if (files.length) onUpload(files)
              }}
            />
          </div>
        </div>

        <TextField
          label="Nome no catálogo"
          icon={<TagIcon className="h-4 w-4" />}
          value={draft.name}
          maxLength={255}
          placeholder={product.product_name}
          onChange={(event) => onChange({ name: event.target.value })}
        />

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-[var(--ink-soft)]">Descrição</span>
          <textarea
            value={draft.description}
            rows={3}
            placeholder={product.product_description || 'Ex.: Pão brioche, 180 g de carne e queijo cheddar'}
            onChange={(event) => onChange({ description: event.target.value })}
            className={inputClass}
          />
          {product.product_description && !draft.description.trim() && (
            <span className="text-[12px] text-[var(--muted)]">Em branco: mostra a descrição do cadastro do produto.</span>
          )}
        </label>

        <div>
          <MoneyField
            label="Preço no catálogo"
            icon={<DollarSignIcon className="h-4 w-4" />}
            value={draft.price}
            onChange={(event) => onChange({ price: event.target.value })}
          />
          <p className="mt-1.5 text-[12px] text-[var(--muted)]">
            No cadastro (balcão): {formatCurrency(product.product_price)}. Mudar aqui não muda o preço do balcão.
          </p>
        </div>

        <div>
          <p className="mb-2 text-[12px] font-semibold text-[var(--ink-soft)]">Categorias</p>
          {categories.length === 0 ? (
            <p className="text-[12.5px] text-[var(--muted)]">Crie uma categoria na lista para organizar os produtos.</p>
          ) : (
            <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              {categories.map((category) => {
                const selected = draft.categoryIds.includes(category.id)
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange({
                        categoryIds: selected
                          ? draft.categoryIds.filter((id) => id !== category.id)
                          : [...draft.categoryIds, category.id],
                      })
                    }
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition ${
                      selected
                        ? 'bg-[var(--blue-500)] text-white'
                        : 'bg-[var(--page)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {selected && <CheckCircleIcon className="h-3.5 w-3.5" />}
                    {category.name}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div>
          <p className="mb-2 text-[14px] font-bold text-[var(--ink)]">Complementos</p>
          {showComplements ? (
            <ComplementsEditor value={draft.complements} onChange={(complements) => onChange({ complements })} token={token} />
          ) : (
            <button type="button" onClick={() => setShowComplements(true)} className={`${buttonSecondary} !px-4 !py-2.5 !text-[13px]`}>
              Adicionar sabores, bordas ou adicionais
            </button>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-col gap-3 rounded-b-2xl border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 sm:px-5">
        {error && <Tip tone="bad">{error}</Tip>}
        <div className="flex items-center justify-end gap-3">
          <span className="mr-auto text-[12.5px] text-[var(--muted)]">
            {dirty ? 'Você tem mudanças para salvar.' : 'Tudo salvo.'}
          </span>
          <button type="button" onClick={onSave} disabled={!dirty || saving} className={`${buttonPrimary} !py-2.5`}>
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </section>
  )
}
