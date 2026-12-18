import { useCallback, useEffect, useState } from "react";
import {
  SALES_AGENT_LABELS,
  SALES_STATUS_LABELS,
  fetchSalesDashboard,
  fetchSalesLeads,
  formatPhoneBr,
  startSalesSearch,
  updateSalesLead,
  type SalesDashboard,
  type SalesLead,
  type SalesLeadPage,
  type SalesLeadStatus,
} from "../lib/salesAgents";
import { ApiError } from "../lib/api";
import { formatDateTime } from "../lib/format";
import {
  MapPinIcon,
  RefreshIcon,
  SearchIcon,
  TargetIcon,
  WhatsappIcon,
} from "../components/icons";
import type { AuthSession } from "../lib/auth";
import { SalesAgentControl } from "./sales/SalesAgentControl";
import { SalesLeadConversation } from "./sales/SalesLeadConversation";

interface SalesAgentsPageProps {
  session: AuthSession;
}

const inputClass =
  "rounded-xl bg-[var(--page)] px-3 py-2 text-[13px] text-[var(--ink)] ring-1 ring-transparent focus:outline-none focus:ring-[var(--blue-300)]";

const FUNNEL: SalesLeadStatus[] = [
  "novo",
  "contatado",
  "respondeu",
  "demonstracao",
  "teste",
  "cliente",
];

const STATUS_TONE: Record<SalesLeadStatus, string> = {
  novo: "bg-[var(--page)] text-[var(--ink-soft)]",
  contatado: "bg-sky-500/10 text-sky-600",
  respondeu: "bg-indigo-500/10 text-indigo-600",
  demonstracao: "bg-amber-500/10 text-amber-600",
  teste: "bg-violet-500/10 text-violet-600",
  cliente: "bg-emerald-500/10 text-emerald-600",
  perdido: "bg-rose-500/10 text-rose-600",
  nao_contatar: "bg-[var(--page)] text-[var(--muted)]",
};

const AGENT_TONE: Record<string, string> = {
  prospector: "bg-sky-500/10 text-sky-600",
  contato: "bg-indigo-500/10 text-indigo-600",
  vendedor: "bg-emerald-500/10 text-emerald-600",
  retorno: "bg-amber-500/10 text-amber-600",
  voce: "bg-[var(--page)] text-[var(--ink-soft)]",
};

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-[12px] font-semibold text-[var(--muted)]">{label}</p>
      <p className="mt-1 text-[22px] font-bold tracking-tight tabular-nums text-[var(--ink)]">
        {value}
      </p>
      {hint && (
        <p className="mt-0.5 text-[12px] text-[var(--ink-soft)]">{hint}</p>
      )}
    </div>
  );
}

// Painel dos agentes de vendas (só a matriz): meta de clientes, funil, leads achados no Google
// Maps e o feed do que cada agente fez.
export function SalesAgentsPage({ session }: SalesAgentsPageProps) {
  const token = session.token.token;
  const [dashboard, setDashboard] = useState<SalesDashboard | null>(null);
  const [leads, setLeads] = useState<SalesLeadPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [openLeadId, setOpenLeadId] = useState<string | null>(null);

  const [status, setStatus] = useState("");
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [onlyWhatsapp, setOnlyWhatsapp] = useState(false);
  const [page, setPage] = useState(1);

  const loadDashboard = useCallback(() => {
    return fetchSalesDashboard(token)
      .then(setDashboard)
      .catch((err) =>
        setError(
          err instanceof ApiError
            ? err.message
            : "Não foi possível carregar o painel.",
        ),
      );
  }, [token]);

  const loadLeads = useCallback(() => {
    return fetchSalesLeads(token, {
      status,
      niche,
      city,
      search,
      mobile: onlyWhatsapp,
      page,
    })
      .then(setLeads)
      .catch(() => setLeads(null));
  }, [token, status, niche, city, search, onlyWhatsapp, page]);

  useEffect(() => {
    setLoading(true);
    loadDashboard().finally(() => setLoading(false));
  }, [loadDashboard]);

  useEffect(() => {
    const timer = setTimeout(loadLeads, 250);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  // enquanto tiver busca rodando na Apify, atualiza sozinho
  const running =
    (dashboard?.searches.some((s) => s.status === "running") ?? false) ||
    (dashboard?.settings.active ?? false);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      loadDashboard();
      loadLeads();
    }, 30000);
    return () => clearInterval(timer);
  }, [running, loadDashboard, loadLeads]);

  async function handleSearch(nicheKey?: string) {
    setSearching(nicheKey || "all");
    setMessage(null);
    try {
      const result = await startSalesSearch(
        token,
        nicheKey ? { niche: nicheKey } : {},
      );
      const failed = result.searches.filter((s) => s.status === "error");
      setMessage(
        failed.length
          ? `Algumas buscas falharam: ${failed.map((s) => s.error).join("; ")}`
          : `${result.searches.length} busca(s) iniciada(s) no Google Maps. Os leads aparecem em alguns minutos.`,
      );
      await loadDashboard();
    } catch (err) {
      setMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível iniciar a busca.",
      );
    } finally {
      setSearching(null);
    }
  }

  async function handleStatus(lead: SalesLead, next: SalesLeadStatus) {
    try {
      await updateSalesLead(token, lead.id, { status: next });
      await Promise.all([loadDashboard(), loadLeads()]);
    } catch (err) {
      setMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível alterar o lead.",
      );
    }
  }

  if (loading && !dashboard) {
    return <p className="p-6 text-[14px] text-[var(--muted)]">Carregando…</p>;
  }
  if (error && !dashboard) {
    return <p className="p-6 text-[14px] text-[var(--red-500)]">{error}</p>;
  }
  if (!dashboard) return null;

  const progress = Math.min(
    100,
    Math.round((dashboard.clients / Math.max(dashboard.goal, 1)) * 100),
  );
  const withWhatsapp = dashboard.niches.reduce(
    (sum, n) => sum + n.com_whatsapp,
    0,
  );

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--ink)]">
            Agentes de vendas
          </h1>
          <p className="text-[13px] text-[var(--ink-soft)]">
            Prospecção em {dashboard.cities.join(" e ")} · guincho, locação de
            veículos, lanchonete e chaveiro
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              loadDashboard();
              loadLeads();
            }}
            className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3.5 py-2 text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--page)]"
          >
            <RefreshIcon className="h-4 w-4" /> Atualizar
          </button>
          <button
            type="button"
            disabled={!!searching}
            onClick={() => handleSearch()}
            className="flex items-center gap-2 rounded-xl bg-[var(--blue-600)] px-3.5 py-2 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            <SearchIcon className="h-4 w-4" />{" "}
            {searching === "all"
              ? "Iniciando…"
              : "Buscar leads (todos os nichos)"}
          </button>
        </div>
      </div>

      <SalesAgentControl
        token={token}
        settings={dashboard.settings}
        onSaved={() => loadDashboard()}
      />

      {dashboard.attention.length > 0 && (
        <section className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
          <h2 className="mb-2 text-[15px] font-bold text-[var(--ink)]">
            Precisa de você ({dashboard.attention.length})
          </h2>
          <ul className="flex flex-col gap-2">
            {dashboard.attention.map((lead) => (
              <li
                key={lead.id}
                className="flex flex-wrap items-center gap-2 text-[13px]"
              >
                <button
                  type="button"
                  onClick={() => setOpenLeadId(lead.id)}
                  className="font-semibold text-[var(--ink)] hover:underline"
                >
                  {lead.name}
                </button>
                <span className="text-[var(--ink-soft)]">
                  — {lead.attention_reason}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {message && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-[13px] text-[var(--ink)]">
          {message}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 md:col-span-2">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-[12px] font-semibold text-[var(--muted)]">
              <TargetIcon className="h-4 w-4" /> Meta de clientes
            </p>
            <p className="text-[12px] font-semibold text-[var(--ink-soft)]">
              {progress}%
            </p>
          </div>
          <p className="mt-1 text-[28px] font-bold tracking-tight tabular-nums text-[var(--ink)]">
            {dashboard.clients}{" "}
            <span className="text-[18px] text-[var(--muted)]">
              / {dashboard.goal}
            </span>
          </p>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--page)]">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <StatCard
          label="Leads encontrados"
          value={String(dashboard.total)}
          hint={`${withWhatsapp} com celular (WhatsApp)`}
        />
        <StatCard
          label="Contatos hoje"
          value={`${dashboard.contacted_today} / ${dashboard.settings.daily_limit}`}
          hint={
            dashboard.apify
              ? `Apify: US$ ${dashboard.apify.used_usd.toFixed(2)} de US$ ${dashboard.apify.limit_usd.toFixed(2)} no mês`
              : `Janela ${dashboard.settings.window_start}–${dashboard.settings.window_end}`
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        {FUNNEL.map((key) => (
          <button
            type="button"
            key={key}
            onClick={() => {
              setStatus(status === key ? "" : key);
              setPage(1);
            }}
            className={`rounded-2xl border px-3 py-2.5 text-left transition ${
              status === key
                ? "border-[var(--blue-300)] bg-[var(--surface)]"
                : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--page)]"
            }`}
          >
            <p className="text-[11.5px] font-semibold text-[var(--muted)]">
              {SALES_STATUS_LABELS[key]}
            </p>
            <p className="text-[20px] font-bold tabular-nums text-[var(--ink)]">
              {dashboard.funnel[key] || 0}
            </p>
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        {dashboard.niches.map((n) => (
          <div
            key={n.key}
            className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
          >
            <div>
              <p className="text-[13px] font-bold text-[var(--ink)]">
                {n.label}
              </p>
              <p className="text-[12px] text-[var(--ink-soft)]">
                {n.total} leads · {n.com_whatsapp} celular · {n.clientes}{" "}
                clientes
              </p>
            </div>
            <button
              type="button"
              disabled={!!searching}
              onClick={() => handleSearch(n.key)}
              className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--page)] disabled:opacity-60"
            >
              {searching === n.key ? "…" : "Buscar"}
            </button>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-[15px] font-bold text-[var(--ink)]">
              Leads
            </h2>
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar nome, telefone, bairro"
              className={`${inputClass} w-[220px]`}
            />
            <select
              value={niche}
              onChange={(e) => {
                setNiche(e.target.value);
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">Todos os nichos</option>
              {dashboard.niches.map((n) => (
                <option key={n.key} value={n.key}>
                  {n.label}
                </option>
              ))}
            </select>
            <select
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">Todas as cidades</option>
              {dashboard.cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">Todas as situações</option>
              {(Object.keys(SALES_STATUS_LABELS) as SalesLeadStatus[]).map(
                (s) => (
                  <option key={s} value={s}>
                    {SALES_STATUS_LABELS[s]}
                  </option>
                ),
              )}
            </select>
            <label className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={onlyWhatsapp}
                onChange={(e) => {
                  setOnlyWhatsapp(e.target.checked);
                  setPage(1);
                }}
              />
              Só celular
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[11.5px] font-semibold text-[var(--muted)]">
                  <th className="py-2 pr-3">Empresa</th>
                  <th className="py-2 pr-3">Telefone</th>
                  <th className="py-2 pr-3">Local</th>
                  <th className="py-2 pr-3">Google</th>
                  <th className="py-2 pr-3">Nota</th>
                  <th className="py-2">Situação</th>
                </tr>
              </thead>
              <tbody>
                {(leads?.data || []).map((lead) => (
                  <tr
                    key={lead.id}
                    className="border-b border-[var(--border)] last:border-0"
                  >
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => setOpenLeadId(lead.id)}
                        className="text-left font-semibold text-[var(--ink)] hover:underline"
                      >
                        {lead.name}
                      </button>
                      {lead.agent_paused && (
                        <span className="ml-2 rounded bg-rose-500/10 px-1.5 py-0.5 text-[10.5px] font-bold text-rose-600">
                          agente pausado
                        </span>
                      )}
                      <p className="text-[12px] text-[var(--muted)]">
                        {lead.category || lead.niche}
                        {lead.notes ? ` · ${lead.notes}` : ""}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {lead.phone ? (
                        lead.mobile ? (
                          <a
                            href={`https://wa.me/${lead.phone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 font-semibold text-emerald-600 hover:underline"
                          >
                            <WhatsappIcon className="h-3.5 w-3.5" />{" "}
                            {formatPhoneBr(lead.phone)}
                          </a>
                        ) : (
                          <span className="text-[var(--ink-soft)]">
                            {formatPhoneBr(lead.phone)} (fixo)
                          </span>
                        )
                      ) : (
                        <span className="text-[var(--muted)]">
                          sem telefone
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--ink-soft)]">
                      {[lead.district, lead.city].filter(Boolean).join(" · ")}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--ink-soft)]">
                      {lead.maps_url ? (
                        <a
                          href={lead.maps_url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 hover:underline"
                        >
                          <MapPinIcon className="h-3.5 w-3.5" />
                          {lead.rating
                            ? `${Number(lead.rating).toFixed(1)} ★`
                            : "Mapa"}
                          {lead.reviews_count ? ` (${lead.reviews_count})` : ""}
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums font-semibold text-[var(--ink)]">
                      {lead.score}
                    </td>
                    <td className="py-2.5">
                      <select
                        value={lead.status}
                        onChange={(e) =>
                          handleStatus(lead, e.target.value as SalesLeadStatus)
                        }
                        className={`rounded-lg px-2 py-1 text-[12px] font-semibold ${STATUS_TONE[lead.status]}`}
                      >
                        {(
                          Object.keys(SALES_STATUS_LABELS) as SalesLeadStatus[]
                        ).map((s) => (
                          <option key={s} value={s}>
                            {SALES_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
                {leads && leads.data.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-[13px] text-[var(--muted)]"
                    >
                      Nenhum lead ainda. Clique em “Buscar leads” para o
                      prospector procurar no Google Maps.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {leads && leads.meta.last_page > 1 && (
            <div className="flex items-center justify-between text-[12.5px] text-[var(--ink-soft)]">
              <span>
                {leads.meta.total} leads · página {leads.meta.current_page} de{" "}
                {leads.meta.last_page}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-semibold disabled:opacity-50"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={page >= leads.meta.last_page}
                  onClick={() => setPage(page + 1)}
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-semibold disabled:opacity-50"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="mb-3 text-[15px] font-bold text-[var(--ink)]">
              Próximas visitas
            </h2>
            <ul className="flex flex-col gap-2">
              {dashboard.visits.map((lead) => (
                <li key={lead.id} className="text-[13px]">
                  <button
                    type="button"
                    onClick={() => setOpenLeadId(lead.id)}
                    className="text-left font-semibold text-[var(--ink)] hover:underline"
                  >
                    {formatDateTime(lead.visit_at)} · {lead.name}
                  </button>
                  <p className="text-[12px] text-[var(--ink-soft)]">
                    {lead.contact_name ? `${lead.contact_name} · ` : ""}
                    {lead.address ||
                      [lead.district, lead.city].filter(Boolean).join(", ")}
                  </p>
                </li>
              ))}
              {dashboard.visits.length === 0 && (
                <li className="text-[13px] text-[var(--muted)]">
                  Nenhuma visita marcada.
                </li>
              )}
            </ul>
          </section>

          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="mb-3 text-[15px] font-bold text-[var(--ink)]">
              Conversas em andamento
            </h2>
            <ul className="flex max-h-[300px] flex-col gap-2 overflow-y-auto">
              {dashboard.conversations.map((lead) => (
                <li
                  key={lead.id}
                  className="flex items-center justify-between gap-2 text-[13px]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenLeadId(lead.id)}
                    className="truncate text-left font-semibold text-[var(--ink)] hover:underline"
                  >
                    {lead.name}
                  </button>
                  <span
                    className={`flex-none rounded-md px-1.5 py-0.5 text-[11px] font-bold ${STATUS_TONE[lead.status]}`}
                  >
                    {lead.agent_paused
                      ? "com você"
                      : SALES_STATUS_LABELS[lead.status]}
                  </span>
                </li>
              ))}
              {dashboard.conversations.length === 0 && (
                <li className="text-[13px] text-[var(--muted)]">
                  Ninguém respondeu ainda.
                </li>
              )}
            </ul>
          </section>

          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="mb-3 text-[15px] font-bold text-[var(--ink)]">
              O que os agentes estão fazendo
            </h2>
            <ul className="flex max-h-[520px] flex-col gap-3 overflow-y-auto">
              {dashboard.events.map((event) => (
                <li key={event.id} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${AGENT_TONE[event.agent] || AGENT_TONE.voce}`}
                    >
                      {SALES_AGENT_LABELS[event.agent] || event.agent}
                    </span>
                    <span className="text-[11.5px] text-[var(--muted)]">
                      {formatDateTime(event.created_at)}
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--ink)]">
                    {event.description}
                  </p>
                </li>
              ))}
              {dashboard.events.length === 0 && (
                <li className="text-[13px] text-[var(--muted)]">
                  Nada ainda. Os agentes registram aqui cada passo.
                </li>
              )}
            </ul>
          </section>

          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="mb-3 text-[15px] font-bold text-[var(--ink)]">
              Buscas no Google Maps
            </h2>
            <ul className="flex flex-col gap-2">
              {dashboard.searches.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 text-[12.5px]"
                >
                  <span className="text-[var(--ink)]">
                    {dashboard.niches.find((n) => n.key === s.niche)?.label ||
                      s.niche}{" "}
                    · {s.city}
                  </span>
                  <span
                    className={
                      s.status === "running"
                        ? "font-semibold text-amber-600"
                        : s.status === "error"
                          ? "font-semibold text-rose-600"
                          : "text-[var(--ink-soft)]"
                    }
                    title={s.error || undefined}
                  >
                    {s.status === "running"
                      ? "buscando…"
                      : s.status === "error"
                        ? "erro"
                        : `+${s.inserted} de ${s.found}`}
                  </span>
                </li>
              ))}
              {dashboard.searches.length === 0 && (
                <li className="text-[13px] text-[var(--muted)]">
                  Nenhuma busca feita.
                </li>
              )}
            </ul>
          </section>
        </aside>
      </div>

      {openLeadId && (
        <SalesLeadConversation
          token={token}
          leadId={openLeadId}
          onClose={() => setOpenLeadId(null)}
          onChanged={() => {
            loadDashboard();
            loadLeads();
          }}
        />
      )}
    </div>
  );
}
