import { apiDelete, apiGet, apiPost, apiPut } from './api'

// 99Food ("nnfood" no código)
export interface NnfoodStoreRecord {
  id: string
  shop_id: string
  shop_name: string | null
  status: 'authorized' | 'revoked'
  auto_confirm: boolean
  authorized_at: string | null
}

export interface NnfoodCredentialsCheck {
  mode: 'production' | 'test'
  configured: boolean
  accepted: boolean
  shops: { shopId: string; appShopId: string; name: string | null; bound: boolean }[]
  error: string | null
}

export function fetchNnfoodStores(token: string, companyId: string) {
  return apiGet<NnfoodStoreRecord[]>('/nnfood/stores', { company_id: companyId }, token)
}

export function createNnfoodAuthorizationUrl(token: string, companyId: string) {
  return apiPost<{ url: string }>('/nnfood/stores/authorization-url', { company_id: companyId }, token)
}

export function linkNnfoodStore(token: string, companyId: string, shopId: string) {
  return apiPost<NnfoodStoreRecord>('/nnfood/stores/link', { company_id: companyId, shop_id: shopId }, token)
}

export function updateNnfoodStore(token: string, id: string, autoConfirm: boolean) {
  return apiPut<NnfoodStoreRecord>(`/nnfood/stores/${id}`, { auto_confirm: autoConfirm }, token)
}

export function disconnectNnfoodStore(token: string, id: string) {
  return apiDelete<NnfoodStoreRecord>(`/nnfood/stores/${id}`, token)
}

export function testNnfoodCredentials(token: string, companyId: string) {
  return apiPost<NnfoodCredentialsCheck>('/nnfood/credentials/test', { company_id: companyId }, token)
}
