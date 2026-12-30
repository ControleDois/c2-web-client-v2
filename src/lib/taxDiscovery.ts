import { apiGet, apiPost } from './api'

export interface TaxSuggestion {
  ncm: string
  cest: string | null
  confidence: 'sure' | 'review'
  reasons: string[]
  profile: {
    icms_situacao_tributaria: string
    icms_aliquota: number
    pis_situacao_tributaria: string
    pis_aliquota_porcentual: number
    cofins_aliquota_porcentual: number
    ibs_cbs_classificacao_tributaria: string | null
  }
}

export interface TaxDiscoveryItem {
  id: string
  name: string
  ncm: string | null
  current: { icms_situacao_tributaria: string; pis_situacao_tributaria: string } | null
  status: 'ok' | 'empty' | 'different' | 'unknown'
  suggestion: TaxSuggestion | null
}

export interface TaxDiscovery {
  regime: {
    current: number
    current_name: string
    recommended: number | null
    recommended_name: string | null
    source: string | null
  }
  items: TaxDiscoveryItem[]
}

export function fetchTaxDiscovery(token: string, companyId: string): Promise<TaxDiscovery> {
  return apiGet<TaxDiscovery>('/tax-discovery', { companyId }, token)
}

export function applyTaxRegime(token: string, companyId: string): Promise<TaxDiscovery> {
  return apiPost<TaxDiscovery>('/tax-discovery/regime', { company_id: companyId }, token)
}

export function applyTaxDiscovery(token: string, companyId: string, productIds: string[]): Promise<{ applied: number }> {
  return apiPost('/tax-discovery/apply', { company_id: companyId, product_ids: productIds }, token)
}
