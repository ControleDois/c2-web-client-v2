import { useEffect, useMemo, useState } from 'react'
import type { ConfigPayload, ShopOpeningHour, ShopPayload } from '../../lib/config'
import { TextField } from '../../components/form/TextField'
import { SectionCard } from '../../components/SectionCard'
import { IfoodMerchantCard } from './IfoodMerchantCard'
import { NnfoodStoreCard } from './NnfoodStoreCard'
import { ShopCatalogCard } from './ShopCatalogCard'
import type { AuthSession, AuthCompany } from '../../lib/auth'
import { LinkIcon, TagIcon, PaperclipIcon, TrashIcon, PlusIcon, CheckCircleIcon } from '../../components/icons'

interface LojaOnlineSectionProps {
  value: ConfigPayload
  onChange: (patch: Partial<ConfigPayload>) => void
  session: AuthSession
  company: AuthCompany
}

const CARDAPIO_BASE_URL = (import.meta.env.VITE_CARDAPIO_URL ?? 'https://cardapio.controledois.com.br').replace(/\/$/, '')

function toSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-/, '')
}

const WEEKDAY_LABELS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

function defaultOpeningHours(): ShopOpeningHour[] {
  return Array.from({ length: 7 }).map((_, weekday) => ({ weekday, enabled: false, opens: '08:00', closes: '18:00' }))
}

// Garante ao menos um período (desligado) em cada dia da semana e agrupa por dia,
// mantendo a ordem dos períodos dentro do dia.
function normalizeOpeningHours(hours: ShopOpeningHour[]): ShopOpeningHour[] {
  const all = [...hours]
  for (let weekday = 0; weekday < 7; weekday += 1) {
    if (!all.some((hour) => hour.weekday === weekday)) {
      all.push({ weekday, enabled: false, opens: '08:00', closes: '18:00' })
    }
  }
  return all
    .map((hour, index) => ({ hour, index }))
    .sort((a, b) => a.hour.weekday - b.hour.weekday || a.index - b.index)
    .map((entry) => entry.hour)
}

function defaultShop(): ShopPayload {
  return { link_url: '', is_active: false, accepting_orders: true, opening_hours: defaultOpeningHours(), categories: [] }
}

export function LojaOnlineSection({ value, onChange, session, company }: LojaOnlineSectionProps) {
  const [categoryInput, setCategoryInput] = useState('')
  const [copied, setCopied] = useState(false)

  const shop = value.shop ?? defaultShop()
  const openingHours = normalizeOpeningHours(shop.opening_hours ?? defaultOpeningHours())

  const publicUrl = useMemo(() => {
    if (!shop.link_url) return ''
    return `${CARDAPIO_BASE_URL}/${shop.link_url}`
  }, [shop.link_url])

  const newBannerUrl = useMemo(
    () => (shop.banner_file ? URL.createObjectURL(shop.banner_file) : null),
    [shop.banner_file]
  )
  const bannerPreviewUrl = newBannerUrl ?? shop.banner_url ?? null
  useEffect(() => {
    return () => {
      if (newBannerUrl) URL.revokeObjectURL(newBannerUrl)
    }
  }, [newBannerUrl])

  function patchShop(patch: Partial<ShopPayload>) {
    onChange({ shop: { ...shop, ...patch } })
  }

  // Cada período é uma entrada em opening_hours (um dia pode ter várias).
  // `index` é a posição na lista inteira; o dia ligado/desligado vale para
  // todos os períodos dele.
  function updatePeriod(index: number, patch: Partial<ShopOpeningHour>) {
    patchShop({ opening_hours: openingHours.map((hour, i) => (i === index ? { ...hour, ...patch } : hour)) })
  }

  function setDayEnabled(weekday: number, enabled: boolean) {
    patchShop({
      opening_hours: openingHours.map((hour) => (hour.weekday === weekday ? { ...hour, enabled } : hour)),
    })
  }

  function addPeriod(weekday: number) {
    const dayPeriods = openingHours.filter((hour) => hour.weekday === weekday)
    const last = dayPeriods[dayPeriods.length - 1]
    const opens = last && last.closes > last.opens ? last.closes : '18:00'
    const entry: ShopOpeningHour = { weekday, enabled: true, opens, closes: '23:59' }
    const lastIndex = openingHours.map((hour) => hour.weekday).lastIndexOf(weekday)
    const next = [...openingHours]
    next.splice(lastIndex + 1, 0, entry)
    patchShop({ opening_hours: next })
  }

  function removePeriod(index: number) {
    const weekday = openingHours[index].weekday
    if (openingHours.filter((hour) => hour.weekday === weekday).length <= 1) return
    patchShop({ opening_hours: openingHours.filter((_, i) => i !== index) })
  }

  function copyDayToAll(weekday: number) {
    const source = openingHours.filter((hour) => hour.weekday === weekday)
    const copied = WEEKDAY_LABELS.flatMap((_, day) => source.map((hour) => ({ ...hour, weekday: day })))
    patchShop({ opening_hours: copied })
  }

  function addCategory() {
    const name = categoryInput.trim()
    if (!name) return
    const categories = shop.categories ?? []
    if (categories.includes(name)) return
    patchShop({ categories: [...categories, name] })
    setCategoryInput('')
  }

  function removeCategory(name: string) {
    patchShop({ categories: (shop.categories ?? []).filter((c) => c !== name) })
  }

  function handleCopy() {
    if (!publicUrl) return
    navigator.clipboard.writeText(publicUrl).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <span className="text-[12px] font-semibold text-[var(--ink-soft)]">Link público da loja</span>
        <div className="mt-1.5 flex items-center gap-2 rounded-xl bg-[var(--page)] px-3.5 py-2.5">
          <LinkIcon className="h-4 w-4 flex-none text-[var(--muted)]" />
          <span className="w-full truncate text-[13px] text-[var(--ink-soft)]">
            {publicUrl || 'Defina o nome da loja no link abaixo para gerar o endereço'}
          </span>
          {publicUrl && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex-none rounded-lg px-2.5 py-1 text-[12px] font-bold text-[var(--blue-700)] hover:bg-[var(--blue-100)]"
            >
              {copied ? (
                <span className="flex items-center gap-1">
                  <CheckCircleIcon className="h-3.5 w-3.5" /> Copiado
                </span>
              ) : (
                'Copiar'
              )}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <span className="flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-xl bg-[var(--page)] text-[var(--muted)]">
          {bannerPreviewUrl ? (
            <img src={bannerPreviewUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <PaperclipIcon className="h-6 w-6" />
          )}
        </span>
        <label className="flex w-fit cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] px-3.5 py-2 text-[12.5px] font-bold text-[var(--ink-soft)] hover:text-[var(--ink)]">
          <PaperclipIcon className="h-3.5 w-3.5 flex-none" />
          {shop.banner_file ? shop.banner_file.name : 'Selecionar banner'}
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(event) => patchShop({ banner_file: event.target.files?.[0] })}
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <TextField
          label="Nome da loja no link"
          icon={<LinkIcon className="h-4 w-4" />}
          placeholder="minha-loja"
          value={shop.link_url}
          onChange={(event) => patchShop({ link_url: toSlug(event.target.value) })}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-[var(--ink-soft)]">Cor padrão</span>
          <input
            type="color"
            value={shop.color_default ?? '#1478c4'}
            onChange={(event) => patchShop({ color_default: event.target.value })}
            className="h-[42px] w-full cursor-pointer rounded-xl bg-[var(--page)] px-2"
          />
        </label>
        <div className="flex items-end gap-4 pb-2.5">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(shop.is_active)}
              onChange={(event) => patchShop({ is_active: event.target.checked })}
              className="h-4 w-4 accent-[var(--blue-500)]"
            />
            <span className="text-[13px] font-semibold text-[var(--ink)]">Loja ativa</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={shop.accepting_orders ?? true}
              onChange={(event) => patchShop({ accepting_orders: event.target.checked })}
              className="h-4 w-4 accent-[var(--blue-500)]"
            />
            <span className="text-[13px] font-semibold text-[var(--ink)]">Aceitando pedidos</span>
          </label>
          <label
            className="flex items-center gap-2"
            title="Desligado: o cliente entra no cardápio só com o telefone, sem código. Quem digitar o número de um cliente entra como ele e vê os endereços e pedidos dele."
          >
            <input
              type="checkbox"
              checked={shop.require_phone_code ?? true}
              onChange={(event) => patchShop({ require_phone_code: event.target.checked })}
              className="h-4 w-4 accent-[var(--blue-500)]"
            />
            <span className="text-[13px] font-semibold text-[var(--ink)]">Pedir código do WhatsApp para entrar</span>
          </label>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TextField
          label="Taxa de entrega"
          icon={<TagIcon className="h-4 w-4" />}
          type="number"
          value={shop.delivery_fee ?? ''}
          onChange={(event) => patchShop({ delivery_fee: Number(event.target.value) })}
        />
        <TextField
          label="Pedido mínimo"
          icon={<TagIcon className="h-4 w-4" />}
          type="number"
          value={shop.minimum_order_value ?? ''}
          onChange={(event) => patchShop({ minimum_order_value: Number(event.target.value) })}
        />
        <TextField
          label="Raio de entrega (km)"
          icon={<TagIcon className="h-4 w-4" />}
          type="number"
          value={shop.delivery_radius_km ?? ''}
          onChange={(event) => patchShop({ delivery_radius_km: Number(event.target.value) })}
        />
        <TextField
          label="Tempo estimado (min)"
          icon={<TagIcon className="h-4 w-4" />}
          type="number"
          value={shop.estimated_delivery_minutes ?? ''}
          onChange={(event) => patchShop({ estimated_delivery_minutes: Number(event.target.value) })}
        />
      </div>

      <div>
        <h3 className="mb-2 text-[13px] font-bold text-[var(--ink)]">Categorias</h3>
        <div className="mb-2 flex gap-2">
          <input
            type="text"
            value={categoryInput}
            onChange={(event) => setCategoryInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addCategory()
              }
            }}
            placeholder="Ex: Bebidas, Sobremesas"
            className="w-full max-w-xs rounded-xl bg-[var(--page)] px-3.5 py-2.5 text-[13.5px] text-[var(--ink)] ring-1 ring-transparent focus:outline-none focus:ring-[var(--blue-300)]"
          />
          <button
            type="button"
            onClick={addCategory}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-[12.5px] font-bold text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Adicionar
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(shop.categories ?? []).map((category) => (
            <span
              key={category}
              className="flex items-center gap-1.5 rounded-full bg-[var(--blue-100)] px-3 py-1 text-[12px] font-semibold text-[var(--blue-700)]"
            >
              {category}
              <button type="button" onClick={() => removeCategory(category)} aria-label={`Remover ${category}`}>
                <TrashIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-[13px] font-bold text-[var(--ink)]">Horário de funcionamento</h3>
        <p className="mb-2 text-[12px] text-[var(--muted)]">
          Um dia pode ter vários períodos (ex.: 09:00 às 12:00 e 18:00 às 23:00). Se o fechamento for menor que a
          abertura, a loja fecha depois da meia-noite (ex.: 09:00 às 01:00 fecha à 1h do dia seguinte).
        </p>
        <div className="flex flex-col gap-2">
          {WEEKDAY_LABELS.map((label, weekday) => {
            const periods = openingHours
              .map((hour, index) => ({ hour, index }))
              .filter((entry) => entry.hour.weekday === weekday)
            const enabled = periods.some((entry) => entry.hour.enabled)
            return (
              <div key={weekday} className="flex flex-wrap items-start gap-3 rounded-xl bg-[var(--page)] px-4 py-2.5">
                <label className="flex w-32 flex-none items-center gap-2 pt-1.5">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(event) => setDayEnabled(weekday, event.target.checked)}
                    className="h-4 w-4 accent-[var(--blue-500)]"
                  />
                  <span className="text-[13px] font-semibold text-[var(--ink)]">{label}</span>
                </label>

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {periods.map(({ hour, index }) => {
                    const crossesMidnight = hour.closes <= hour.opens
                    return (
                      <div key={index} className="flex flex-wrap items-center gap-2">
                        <input
                          type="time"
                          value={hour.opens}
                          disabled={!enabled}
                          onChange={(event) => updatePeriod(index, { opens: event.target.value })}
                          className="rounded-xl bg-[var(--surface)] px-3 py-1.5 text-[13px] text-[var(--ink)] ring-1 ring-transparent focus:outline-none focus:ring-[var(--blue-300)] disabled:opacity-50"
                        />
                        <span className="text-[12px] text-[var(--muted)]">até</span>
                        <input
                          type="time"
                          value={hour.closes}
                          disabled={!enabled}
                          onChange={(event) => updatePeriod(index, { closes: event.target.value })}
                          className="rounded-xl bg-[var(--surface)] px-3 py-1.5 text-[13px] text-[var(--ink)] ring-1 ring-transparent focus:outline-none focus:ring-[var(--blue-300)] disabled:opacity-50"
                        />
                        {enabled && crossesMidnight && (
                          <span className="text-[11.5px] font-semibold text-[var(--amber-500)]">
                            fecha às {hour.closes} do dia seguinte
                          </span>
                        )}
                        {periods.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePeriod(index)}
                            aria-label="Remover período"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--red-500)]"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )
                  })}
                  {enabled && (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => addPeriod(weekday)}
                        className="flex items-center gap-1 text-[12px] font-bold text-[var(--blue-500)] hover:underline"
                      >
                        <PlusIcon className="h-3 w-3" />
                        Adicionar período
                      </button>
                      <button
                        type="button"
                        onClick={() => copyDayToAll(weekday)}
                        className="text-[12px] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
                      >
                        Copiar para todos os dias
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <SectionCard title="Produtos no cardápio" subtitle="Publique de uma vez os produtos que já têm preço de delivery">
        <ShopCatalogCard session={session} company={company} />
      </SectionCard>

      <SectionCard title="iFood" subtitle="Conecte a loja ao app do iFood, importe o cardápio e sincronize">
        <IfoodMerchantCard session={session} company={company} />
      </SectionCard>

      <SectionCard title="99Food" subtitle="Conecte a loja para os pedidos da 99Food caírem no delivery">
        <NnfoodStoreCard session={session} company={company} />
      </SectionCard>
    </div>
  )
}
