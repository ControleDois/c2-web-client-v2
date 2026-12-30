import { apiGet, apiPut } from './api'

export interface FiscalApiAccount {
  id: string
  name: string
  email: string
  phone: string | null
  document: string | null
  status: 'active' | 'blocked'
  live_enabled: boolean
  live_requested_at: string | null
  monthly_document_limit: number | null
  email_verified_at: string | null
  created_at: string
  companies_count: number
  month_documents: number
}

export interface FiscalApiAccountChanges {
  live_enabled?: boolean
  status?: 'active' | 'blocked'
  monthly_document_limit?: number | null
}

export function fetchFiscalApiAccounts(token: string) {
  return apiGet<FiscalApiAccount[]>('/fiscal-api-accounts', {}, token)
}

export function updateFiscalApiAccount(token: string, id: string, changes: FiscalApiAccountChanges) {
  return apiPut<unknown>(`/fiscal-api-accounts/${id}`, changes, token)
}
