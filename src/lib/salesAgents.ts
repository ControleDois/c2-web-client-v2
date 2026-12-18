import { apiGet, apiPost, apiPut } from './api'

// Agentes de vendas da matriz: prospecção de leads no Google Maps (Apify) e o que cada agente fez.

export type SalesLeadStatus =
  | 'novo'
  | 'contatado'
  | 'respondeu'
  | 'demonstracao'
  | 'teste'
  | 'cliente'
  | 'perdido'
  | 'nao_contatar'

export const SALES_STATUS_LABELS: Record<SalesLeadStatus, string> = {
  novo: 'Novo',
  contatado: 'Contatado',
  respondeu: 'Respondeu',
  demonstracao: 'Demonstração',
  teste: 'Teste grátis',
  cliente: 'Cliente',
  perdido: 'Perdido',
  nao_contatar: 'Não contatar',
}

export const SALES_AGENT_LABELS: Record<string, string> = {
  prospector: 'Prospector',
  contato: 'Contato',
  vendedor: 'Vendedor',
  retorno: 'Retorno',
  voce: 'Você',
}

export interface SalesLead {
  id: string
  name: string
  category: string | null
  niche: string
  phone: string | null
  mobile: boolean
  address: string | null
  district: string | null
  city: string | null
  website: string | null
  rating: number | null
  reviews_count: number | null
  maps_url: string | null
  score: number
  status: SalesLeadStatus
  notes: string | null
  last_contact_at: string | null
  created_at: string
}

export interface SalesAgentEvent {
  id: string
  lead_id: string | null
  agent: string
  action: string
  description: string
  created_at: string
}

export interface SalesLeadSearch {
  id: string
  niche: string
  city: string
  status: 'running' | 'done' | 'error'
  found: number
  inserted: number
  error: string | null
  created_at: string
  finished_at: string | null
}

export interface SalesDashboard {
  goal: number
  clients: number
  total: number
  contacted_today: number
  funnel: Record<SalesLeadStatus, number>
  settings: {
    goal: number
    daily_limit: number
    window_start: string
    window_end: string
    max_places_per_search: number
    niches: string[]
    cities: string[]
    active: boolean
  }
  niches: { key: string; label: string; total: number; com_whatsapp: number; clientes: number }[]
  cities: string[]
  events: SalesAgentEvent[]
  searches: SalesLeadSearch[]
  apify: { plan: string | null; limit_usd: number; used_usd: number } | null
}

export interface SalesLeadPage {
  meta: { total: number; per_page: number; current_page: number; last_page: number }
  data: SalesLead[]
}

export function fetchSalesDashboard(token: string) {
  return apiGet<SalesDashboard>('/sales-agents/dashboard', {}, token)
}

export function fetchSalesLeads(
  token: string,
  filters: { status?: string; niche?: string; city?: string; search?: string; mobile?: boolean; page?: number }
) {
  return apiGet<SalesLeadPage>(
    '/sales-agents/leads',
    {
      status: filters.status || undefined,
      niche: filters.niche || undefined,
      city: filters.city || undefined,
      search: filters.search || undefined,
      mobile: filters.mobile ? 'true' : undefined,
      page: String(filters.page || 1),
      perPage: '30',
    },
    token
  )
}

export function updateSalesLead(token: string, id: string, data: { status?: SalesLeadStatus; notes?: string }) {
  return apiPut<SalesLead>(`/sales-agents/leads/${id}`, data, token)
}

export function startSalesSearch(token: string, data: { niche?: string; city?: string } = {}) {
  return apiPost<{ searches: SalesLeadSearch[] }>('/sales-agents/search', data, token)
}

export function formatPhoneBr(phone: string | null) {
  const d = String(phone || '').replace(/\D/g, '').replace(/^55/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return phone || ''
}
