import { apiDelete, apiGet, apiPostForm, apiPutForm } from "./api";

// Status do WhatsApp (stories) publicados pela Uazapi: agendados uma vez ou recorrentes.

export const STATUS_POST_SITUATION: Record<
  number,
  { label: string; tone: string }
> = {
  0: { label: "Pausado", tone: "bg-[var(--page)] text-[var(--ink-soft)]" },
  1: { label: "Agendado", tone: "bg-sky-500/10 text-sky-600" },
  2: { label: "Publicando", tone: "bg-amber-500/10 text-amber-600" },
  3: { label: "Publicado", tone: "bg-emerald-500/10 text-emerald-600" },
  4: { label: "Cancelado", tone: "bg-[var(--page)] text-[var(--muted)]" },
  5: { label: "Erro", tone: "bg-rose-500/10 text-rose-600" },
};

export const RECURRENCE_LABELS: Record<number, string> = {
  0: "Uma vez",
  1: "Todo dia",
  2: "Toda semana",
  3: "Todo mês",
};

export const WEEKDAY_LABELS = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];

export interface WhatsappStatusPost {
  id: string;
  whatsapp_id: string;
  title: string;
  caption: string | null;
  media_type: "image" | "video";
  file_url: string;
  schedule_date: string;
  recurrence_type: number;
  recurrence_time: string | null;
  recurrence_day_of_week: number | null;
  recurrence_day_of_month: number | null;
  publish_date: string | null;
  status: number;
  last_error: string | null;
  views_count: number;
  whatsapp?: { id: string; name: string; phone: string; status: number } | null;
}

export interface WhatsappStatusView {
  id: string;
  phone: string | null;
  name: string | null;
  viewed_at: string;
  contact?: { name: string } | null;
}

interface Paginated<T> {
  data: T[];
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
  };
}

export function fetchStatusPosts(
  token: string,
  companyId: string,
  options: { search?: string; status?: string; page?: number } = {},
) {
  return apiGet<Paginated<WhatsappStatusPost>>(
    "/whatsapp-status-post",
    {
      companyId,
      search: options.search || undefined,
      status: options.status || undefined,
      page: String(options.page || 1),
      limit: "50",
    },
    token,
  );
}

export function fetchStatusPostViews(token: string, id: string) {
  return apiGet<WhatsappStatusView[]>(
    `/whatsapp-status-post/${id}/views`,
    {},
    token,
  );
}

export interface StatusPostPayload {
  companyId: string;
  whatsappId: string;
  title: string;
  caption: string;
  status: number;
  recurrenceType: number;
  scheduleDate?: string;
  recurrenceTime?: string;
  recurrenceDayOfWeek?: number;
  recurrenceDayOfMonth?: number;
  file?: File | null;
}

function toForm(payload: StatusPostPayload) {
  const form = new FormData();
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === null || key === "file") continue;
    form.append(key, String(value));
  }
  if (payload.file) form.append("file", payload.file);
  return form;
}

export function createStatusPost(token: string, payload: StatusPostPayload) {
  return apiPostForm<WhatsappStatusPost>(
    "/whatsapp-status-post",
    toForm(payload),
    token,
  );
}

export function updateStatusPost(
  token: string,
  id: string,
  payload: StatusPostPayload,
) {
  return apiPutForm<WhatsappStatusPost>(
    `/whatsapp-status-post/${id}`,
    toForm(payload),
    token,
  );
}

export function deleteStatusPost(token: string, id: string) {
  return apiDelete<{ success: boolean }>(`/whatsapp-status-post/${id}`, token);
}

export function describeRecurrence(post: WhatsappStatusPost) {
  const time = post.recurrence_time || "";
  if (post.recurrence_type === 1) return `Todo dia às ${time}`;
  if (post.recurrence_type === 2)
    return `Toda ${WEEKDAY_LABELS[post.recurrence_day_of_week ?? 0]} às ${time}`;
  if (post.recurrence_type === 3)
    return `Todo dia ${post.recurrence_day_of_month} às ${time}`;
  return "Uma vez";
}
