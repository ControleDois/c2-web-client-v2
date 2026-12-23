import { apiGet, apiPost, apiPut } from "./api";

// Agentes de vendas da matriz: prospecção de leads no Google Maps (Apify) e o que cada agente fez.

export type SalesLeadStatus =
  | "novo"
  | "contatado"
  | "respondeu"
  | "demonstracao"
  | "teste"
  | "cliente"
  | "perdido"
  | "nao_contatar";

export const SALES_STATUS_LABELS: Record<SalesLeadStatus, string> = {
  novo: "Novo",
  contatado: "Contatado",
  respondeu: "Respondeu",
  demonstracao: "Demonstração",
  teste: "Teste grátis",
  cliente: "Cliente",
  perdido: "Perdido",
  nao_contatar: "Não contatar",
};

export const SALES_AGENT_LABELS: Record<string, string> = {
  prospector: "Prospector",
  contato: "Contato",
  vendedor: "Vendedor",
  retorno: "Retorno",
  voce: "Você",
};

export interface SalesLead {
  id: string;
  name: string;
  category: string | null;
  niche: string;
  phone: string | null;
  mobile: boolean;
  address: string | null;
  district: string | null;
  city: string | null;
  website: string | null;
  rating: number | null;
  reviews_count: number | null;
  maps_url: string | null;
  score: number;
  status: SalesLeadStatus;
  notes: string | null;
  last_contact_at: string | null;
  created_at: string;
  contact_name: string | null;
  agent_paused: boolean;
  needs_attention: boolean;
  attention_reason: string | null;
  first_contact_at: string | null;
  visit_at: string | null;
  is_bot?: boolean;
  archived_at?: string | null;
}

export type SalesConversationTab = "attention" | "active" | "bots" | "archived";

export interface SalesConversationRow extends SalesLead {
  last_message: string | null;
  last_author: "lead" | "agente" | "voce" | null;
}

export interface SalesConversationList {
  counts: Record<SalesConversationTab, number>;
  data: SalesConversationRow[];
}

export interface SalesLeadMessage {
  id: string;
  author: "lead" | "agente" | "voce";
  body: string;
  created_at: string;
}

export interface SalesLeadDetail {
  lead: SalesLead;
  messages: SalesLeadMessage[];
  events: SalesAgentEvent[];
}

export interface SalesWhatsapp {
  id: string;
  name: string;
  phone: string;
  official: boolean;
}

export interface SalesSettings {
  goal: number;
  daily_limit: number;
  window_start: string;
  window_end: string;
  max_places_per_search: number;
  niches: string[];
  cities: string[];
  active: boolean;
  ai_replies: boolean;
  whatsapp_id: string | null;
  owner_phone: string | null;
  owner_name: string;
  visit_start: string;
  visit_end: string;
  visit_minutes: number;
  visit_buffer_minutes: number;
  work_days: number[];
}

export interface SalesAgentEvent {
  id: string;
  lead_id: string | null;
  agent: string;
  action: string;
  description: string;
  created_at: string;
}

export interface SalesLeadSearch {
  id: string;
  niche: string;
  city: string;
  status: "running" | "done" | "error";
  found: number;
  inserted: number;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface SalesDashboard {
  goal: number;
  clients: number;
  total: number;
  contacted_today: number;
  funnel: Record<SalesLeadStatus, number>;
  settings: SalesSettings;
  attention: SalesLead[];
  visits: SalesLead[];
  conversations: SalesLead[];
  conversation_counts: Record<SalesConversationTab, number>;
  niches: {
    key: string;
    label: string;
    total: number;
    com_whatsapp: number;
    clientes: number;
  }[];
  cities: string[];
  events: SalesAgentEvent[];
  searches: SalesLeadSearch[];
  apify: { plan: string | null; limit_usd: number; used_usd: number } | null;
}

export interface SalesLeadPage {
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
  };
  data: SalesLead[];
}

export function fetchSalesDashboard(token: string) {
  return apiGet<SalesDashboard>("/sales-agents/dashboard", {}, token);
}

export function fetchSalesLeads(
  token: string,
  filters: {
    status?: string;
    niche?: string;
    city?: string;
    search?: string;
    mobile?: boolean;
    page?: number;
    archived?: boolean;
  },
) {
  return apiGet<SalesLeadPage>(
    "/sales-agents/leads",
    {
      status: filters.status || undefined,
      niche: filters.niche || undefined,
      city: filters.city || undefined,
      search: filters.search || undefined,
      mobile: filters.mobile ? "true" : undefined,
      archived: filters.archived ? "true" : undefined,
      page: String(filters.page || 1),
      perPage: "30",
    },
    token,
  );
}

export function updateSalesLead(
  token: string,
  id: string,
  data: { status?: SalesLeadStatus; notes?: string; archived?: boolean },
) {
  return apiPut<SalesLead>(`/sales-agents/leads/${id}`, data, token);
}

export function fetchSalesConversations(
  token: string,
  tab: SalesConversationTab,
) {
  return apiGet<SalesConversationList>(
    "/sales-agents/conversations",
    { tab },
    token,
  );
}

export function startSalesSearch(
  token: string,
  data: { niche?: string; city?: string } = {},
) {
  return apiPost<{ searches: SalesLeadSearch[] }>(
    "/sales-agents/search",
    data,
    token,
  );
}

export function formatPhoneBr(phone: string | null) {
  const d = String(phone || "")
    .replace(/\D/g, "")
    .replace(/^55/, "");
  if (d.length === 11)
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10)
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return phone || "";
}

export function fetchSalesLead(token: string, id: string) {
  return apiGet<SalesLeadDetail>(`/sales-agents/leads/${id}`, {}, token);
}

export function setSalesLeadAgent(
  token: string,
  id: string,
  data: { agentPaused?: boolean; resolved?: boolean; archived?: boolean },
) {
  return apiPut<SalesLead>(`/sales-agents/leads/${id}`, data, token);
}

export function fetchSalesWhatsapps(token: string) {
  return apiGet<SalesWhatsapp[]>("/sales-agents/whatsapps", {}, token);
}

export function updateSalesSettings(
  token: string,
  data: Partial<{
    active: boolean;
    aiReplies: boolean;
    whatsappId: string | null;
    ownerPhone: string;
    ownerName: string;
    dailyLimit: number;
    windowStart: string;
    windowEnd: string;
    visitStart: string;
    visitEnd: string;
    visitMinutes: number;
    visitBufferMinutes: number;
    workDays: number[];
    goal: number;
  }>,
) {
  return apiPut<SalesSettings>("/sales-agents/settings", data, token);
}
