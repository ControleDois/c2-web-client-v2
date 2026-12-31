import { useRef } from 'react'
import { CameraIcon, TrashIcon } from '../../../components/icons'
import { Panel, buttonPrimary, buttonSecondary } from '../../../components/ifood/ui'

export interface AppearanceDraft {
  brand: string
  background: string | null
}

interface AppearancePanelProps {
  draft: AppearanceDraft
  bannerUrl: string | null
  dirty: boolean
  busy: boolean
  onChange: (patch: Partial<AppearanceDraft>) => void
  onSave: () => void
  onUndo: () => void
  onUploadBanner: (file: File) => void
  onDeleteBanner: () => void
}

const BRANDS = ['#e32400', '#d9480f', '#f2b705', '#2b8a3e', '#0b7285', '#1478c4', '#5f3dc4', '#a61e6e', '#1f2328']
const BACKGROUNDS: { value: string | null; label: string }[] = [
  { value: null, label: 'Claro padrão' },
  { value: '#ffffff', label: 'Branco' },
  { value: '#fff6e9', label: 'Creme' },
  { value: '#f1f6ee', label: 'Verde claro' },
  { value: '#fdf0f3', label: 'Rosa claro' },
  { value: '#1d1712', label: 'Café escuro' },
  { value: '#14171c', label: 'Preto' },
]
const DEFAULT_BACKGROUND = '#f5f5f6'

const swatch = (selected: boolean) =>
  `h-10 w-10 rounded-full ring-offset-2 ring-offset-[var(--surface)] transition ${
    selected ? 'ring-2 ring-[var(--blue-500)]' : 'ring-1 ring-[var(--border)] hover:ring-2 hover:ring-[var(--blue-300)]'
  }`

function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-full bg-[var(--page)] py-1 pr-4 pl-1 text-[12.5px] font-bold text-[var(--ink-soft)] hover:text-[var(--ink)]">
      <input
        type="color"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-8 cursor-pointer rounded-full border-0 bg-transparent p-0"
      />
      Outra cor
    </label>
  )
}

export function AppearancePanel({
  draft,
  bannerUrl,
  dirty,
  busy,
  onChange,
  onSave,
  onUndo,
  onUploadBanner,
  onDeleteBanner,
}: AppearancePanelProps) {
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Cores" help="Escolha e veja na hora na prévia. O cliente só vê depois que você salvar.">
        <p className="mb-2.5 text-[12.5px] font-semibold text-[var(--ink-soft)]">Cor principal (botões e destaques)</p>
        <div className="flex flex-wrap items-center gap-3">
          {BRANDS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Cor principal ${color}`}
              aria-pressed={draft.brand.toLowerCase() === color}
              onClick={() => onChange({ brand: color })}
              className={swatch(draft.brand.toLowerCase() === color)}
              style={{ background: color }}
            />
          ))}
          <ColorPicker label="Outra cor principal" value={draft.brand} onChange={(brand) => onChange({ brand })} />
        </div>

        <p className="mt-6 mb-2.5 text-[12.5px] font-semibold text-[var(--ink-soft)]">Fundo do catálogo</p>
        <div className="flex flex-wrap items-center gap-3">
          {BACKGROUNDS.map(({ value, label }) => (
            <button
              key={label}
              type="button"
              aria-label={`Fundo ${label}`}
              title={label}
              aria-pressed={draft.background === value}
              onClick={() => onChange({ background: value })}
              className={swatch(draft.background === value)}
              style={{ background: value ?? DEFAULT_BACKGROUND }}
            />
          ))}
          <ColorPicker
            label="Outra cor de fundo"
            value={draft.background ?? DEFAULT_BACKGROUND}
            onChange={(background) => onChange({ background })}
          />
        </div>
        <p className="mt-3 text-[12px] text-[var(--muted)]">Os textos mudam sozinhos para claro ou escuro, para continuar fácil de ler.</p>

        <div className="mt-5 flex items-center gap-3">
          <button type="button" onClick={onSave} disabled={!dirty || busy} className={`${buttonPrimary} !py-2.5`}>
            {busy ? 'Salvando…' : dirty ? 'Salvar cores' : 'Cores salvas'}
          </button>
          {dirty && (
            <button type="button" onClick={onUndo} disabled={busy} className="text-[13px] font-bold text-[var(--ink-soft)] hover:underline">
              Desfazer
            </button>
          )}
        </div>
      </Panel>

      <Panel title="Imagem de capa" help="Aparece no topo do catálogo. O ideal é uma foto deitada, com pelo menos 1200 x 400.">
        {bannerUrl && <img src={bannerUrl} alt="Capa atual" className="mb-4 h-32 w-full rounded-xl object-cover" />}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={busy} className={`${buttonSecondary} !px-4 !py-2.5`}>
            <CameraIcon className="h-4 w-4" />
            {bannerUrl ? 'Trocar capa' : 'Escolher capa'}
          </button>
          {bannerUrl && (
            <button type="button" onClick={onDeleteBanner} disabled={busy} className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--red-500)] hover:underline">
              <TrashIcon className="h-4 w-4" />
              Tirar capa
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onUploadBanner(file)
            }}
          />
        </div>
      </Panel>
    </div>
  )
}
