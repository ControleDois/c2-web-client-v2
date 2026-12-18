import { apiDelete, apiGet, apiPost, apiPut } from './api'

// Notas de entrada (notas de compra): lidas pelo QR Code da NFC-e ou importadas do Manifesto.
// Entram pendentes; o estoque só muda quando os itens têm produto e alguém dá entrada.

interface Paginated<T> {
  data: T[]
  meta?: { total: number; per_page: number; current_page: number; last_page: number }
}

export interface PurchaseNoteItem {
  id: string
  code_c?: string | null
  description?: string | null
  unit?: string | null
  amount?: number | string | null
  cost_value?: number | string | null
  subtotal?: number | string | null
  product_id?: string | null
  // Quantas unidades do estoque vêm em 1 unidade da nota (1 CX = 12 UN -> 12)
  conversion_factor?: number | string | null
  product?: {
    id: string
    name: string
    barcode?: string | null
    unit?: string | null
    sale_value?: number | string | null
  } | null
}

export interface PurchaseNote {
  id: string
  code?: number | string
  description?: string | null
  document_key?: string | null
  qr_code?: string | null
  total?: number | string | null
  created_at?: string
  entered_at?: string | null
  issuer?: { id: string; name: string; document?: string | null } | null
  products?: PurchaseNoteItem[]
}

// 0 = na fila, 1 = lendo, 2 = pronta, 3 = desistiu (pode tentar de novo)
export interface PurchaseNoteScanJob {
  id: string
  code?: number | string
  url: string
  status: number
  attempts?: number
  last_error?: string | null
  next_attempt_at?: string | null
  purchase_note_id?: string | null
  document_key?: string | null
  created_at?: string
}

export type PurchaseNoteStatusFilter = '' | 'pending' | 'entered'

export function fetchPurchaseNotes(
  token: string,
  companyId: string,
  options: { search?: string; page?: number; limit?: number; status?: PurchaseNoteStatusFilter; month?: string } = {}
) {
  return apiGet<Paginated<PurchaseNote>>(
    '/purchase-note',
    {
      companyId,
      search: options.search || undefined,
      page: String(options.page || 1),
      limit: String(options.limit || 20),
      status: options.status || undefined,
      date: options.month || undefined,
    },
    token
  )
}

export function fetchPurchaseNote(token: string, id: string) {
  return apiGet<PurchaseNote>(`/purchase-note/${id}`, {}, token)
}

export function deletePurchaseNote(token: string, id: string) {
  return apiDelete<void>(`/purchase-note/${id}`, token)
}

export function confirmPurchaseNote(token: string, id: string) {
  return apiPost<PurchaseNote>(`/purchase-note/${id}/confirm-entry`, {}, token)
}

export function linkPurchaseNoteItem(token: string, noteId: string, itemId: string, productId: string | null) {
  return apiPut<PurchaseNoteItem>(`/purchase-note/${noteId}/item/${itemId}`, { productId }, token)
}

// Preço de venda do produto vinculado ao item (muda o cadastro do produto).
export function setPurchaseNoteItemSaleValue(token: string, noteId: string, itemId: string, saleValue: number) {
  return apiPut<PurchaseNoteItem>(`/purchase-note/${noteId}/item/${itemId}`, { sale_value: saleValue }, token)
}

export function setPurchaseNoteItemConversion(token: string, noteId: string, itemId: string, factor: number) {
  return apiPut<PurchaseNoteItem>(`/purchase-note/${noteId}/item/${itemId}`, { conversion_factor: factor }, token)
}

export function createProductFromPurchaseNoteItem(
  token: string,
  noteId: string,
  itemId: string,
  data: { name: string; barcode?: string; unit?: string; sale_value?: number; conversion_factor?: number }
) {
  return apiPost<{ item: PurchaseNoteItem }>(`/purchase-note/${noteId}/item/${itemId}/create-product`, data, token)
}

export function deletePurchaseNoteItem(token: string, noteId: string, itemId: string) {
  return apiDelete<void>(`/purchase-note/${noteId}/item/${itemId}`, token)
}

// Lê o link do QR Code: a nota entra na fila e aparece quando a SEFAZ liberar a consulta.
export function scanPurchaseNote(token: string, companyId: string, url: string) {
  return apiPost<PurchaseNoteScanJob>('/purchase-note/search', { url, companyId }, token)
}

export function fetchPurchaseNoteScanJobs(token: string, companyId: string, limit = 10) {
  return apiGet<PurchaseNoteScanJob[]>('/purchase-note/scan-jobs', { companyId, limit: String(limit) }, token)
}

export function retryPurchaseNoteScanJob(token: string, companyId: string, id: string) {
  return apiPost<PurchaseNoteScanJob>(`/purchase-note/scan-jobs/${id}/retry`, {}, token, { companyId })
}

export function toNumber(value: number | string | null | undefined): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}
