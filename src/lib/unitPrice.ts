import { formatMoneyDisplay, moneyFromTyped, parseMoney } from './money'

// Valor unitário da NF-e: a SEFAZ aceita até 10 casas decimais (308,00 / 6 = 51,333333).
export const UNIT_PRICE_DECIMALS = 10

const unitFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: UNIT_PRICE_DECIMALS,
})

// O valor guardado usa ponto decimal ("51.333"), que parseMoney leria como milhar.
export function parseUnitPrice(value: string | null | undefined): number | null {
  if (!value) return null
  if (value.includes(',')) return parseMoney(value)
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatUnitPrice(value: string | null | undefined): string {
  const parsed = parseUnitPrice(value)
  return parsed === null ? '' : unitFormatter.format(parsed)
}

export interface UnitPriceEdit {
  // Texto em edição livre (com vírgula digitada); null = máscara de centavos.
  text: string | null
  value: string
}

function freeText(text: string): UnitPriceEdit {
  const cleaned = text.replace(/[^\d,]/g, '')
  const comma = cleaned.indexOf(',')
  const integer = (comma < 0 ? cleaned : cleaned.slice(0, comma)).slice(0, 11).replace(/^0+(?=\d)/, '')
  if (comma < 0) return { text: integer, value: integer }
  const decimals = cleaned.slice(comma + 1).replace(/,/g, '').slice(0, UNIT_PRICE_DECIMALS)
  return { text: `${integer || '0'},${decimals}`, value: decimals ? `${integer || '0'}.${decimals}` : integer || '0' }
}

// Só dígitos: igual aos outros campos de dinheiro (7 5 0 0 → 75,00). Ao digitar a
// vírgula, o que foi digitado vira a parte inteira e as casas ficam livres (5 1 , 3 3 3 3 3 3).
// typedDigits: os dígitos da máscara foram digitados agora, e não carregados da nota.
export function typeUnitPrice(
  next: string,
  previous: { shown: string; free: boolean; typedDigits: boolean },
  inserted: string | null
): UnitPriceEdit {
  if (!next.replace(/\D/g, '') && !/[.,]/.test(inserted ?? '')) return { text: null, value: '' }
  if (inserted === ',' || inserted === '.') {
    if (previous.free) {
      // Vírgula repetida não muda nada; sobre o texto todo selecionado, recomeça.
      if (previous.shown.includes(',') && next.length > previous.shown.length) return freeText(previous.shown)
      return freeText(next.replace('.', ','))
    }
    if (next.length <= 1) return freeText('0,')
    if (previous.typedDigits) return freeText(`${previous.shown.replace(/\D/g, '')},`)
    return freeText(previous.shown)
  }
  if (previous.free) return freeText(next)
  return { text: null, value: moneyFromTyped(next) }
}

// Colar "51,333333", "51.333333" ou "R$ 1.234,56" mantém todas as casas.
export function pasteUnitPrice(text: string): UnitPriceEdit | null {
  const cleaned = text.replace(/R\$|\s/g, '')
  if (!/^[\d.,]+$/.test(cleaned)) return null
  const parsed = /^\d+\.\d+$/.test(cleaned) && !/^\d{1,3}\.\d{3}$/.test(cleaned) ? Number(cleaned) : parseMoney(cleaned)
  if (parsed === null || !Number.isFinite(parsed)) return null
  const value = parsed.toFixed(UNIT_PRICE_DECIMALS).replace(/(\.\d{2}\d*?)0+$/, '$1')
  return { text: hasExtraDecimals(parsed) ? value.replace('.', ',') : null, value }
}

export function hasExtraDecimals(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) > 1e-6
}

// Mesma conta do servidor: com mais de 2 casas no unitário (ou 3 na quantidade), o item fecha em centavos.
export function unitPriceTotal(amount: number, unitValue: number): number {
  const total = amount * unitValue
  const extraQuantity = Math.abs(amount * 1000 - Math.round(amount * 1000)) > 1e-6
  return hasExtraDecimals(unitValue) || extraQuantity ? Math.round((total + Number.EPSILON) * 100) / 100 : total
}

export function maskedUnitPrice(value: string | null | undefined): string {
  const parsed = parseUnitPrice(value)
  if (parsed === null) return ''
  return hasExtraDecimals(parsed) ? formatUnitPrice(value) : formatMoneyDisplay(parsed)
}
