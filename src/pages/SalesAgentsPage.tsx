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
  WhatsappIcon,
} from "../components/icons";
import type { AuthSession } from "../lib/auth";
import { SalesAgentControl } from "./sales/SalesAgentControl";
import { SalesLeadConversation } from "./sales/SalesLeadConversation";
import { SalesConversations } from "./sales/SalesConversations";
import { SalesFunnel } from "./sales/SalesFunnel";

interface SalesAgentsPageProps {
  session: AuthSession;
}

type PageTab = "overview" | "conversations" | "leads" | "activity" | "settings";

const PAGE_TABS: { key: PageTab; label: string }[] = [
  { key: "overview", label: "Visão geral" },
  { key: "conversations", label: "Conversas" },
  { key: "leads", label: "Leads" },
  { key: "activity", label: "Atividade" },
  { key: "settings", label: "Configuração" },
];

const inputClass =
  "rounded-xl bg-[var(--page)] px-3 py-2 text-[13px] text-[var(--ink)] ring-1 ring-transparent focus:outline-none focus:ring-[var(--blue-300)]";

const cardClass =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5";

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

function Kpi({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
      <p className="text-[12px] font-medium text-[var(--muted)]">{label}</p>
      <p className="mt-1 text-[26px] leading-none font-bold tracking-tight tabular-nums text-[var(--ink)]">
        {value}
      </p>
      {hint && (
        <p className="mt-1.5 text-[12px] text-[var(--ink-soft)]">{hint}</p>
      )}
      {children}
    </div>
  );
}

// Painel dos agentes de vendas (só a matriz): visão geral com funil, conversas em abas, leads
// achados no Google Maps, o que cada agente fez e a configuração.
export function SalesAgentsPage({ session }: SalesAgentsPageProps) {
  const token = session.token.token;
  const [tab, setTab] = useState<PageTab>("overview");
  const [dashboard, setDashboard] = useState<SalesDashboard | null>(null);
  const [leads, setLeads] = useState<SalesLeadPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [openLeadId, setOpenLeadId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [status, setStatus] = useState("");
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [onlyWhatsapp, setOnlyWhatsapp] = useState(false);
  const [archived, setArchived] = useState(false);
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
      archived,
      page,
    })
      .then(setLeads)
      .catch(() => setLeads(null));
  }, [token, status, niche, city, search, onlyWhatsapp, archived, page]);

  const refreshAll = useCallback(() => {
    loadDashboard();
    loadLeads();
    setRefreshKey((k) => k + 1);
  }, [loadDashboard, loadLeads]);

  useEffect(() => {
    setLoading(true);
    loadDashboard().finally(() => setLoading(false));
  }, [loadDashboard]);

  useEffect(() => {
    const timer = setTimeout(loadLeads, 250);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  // com os agentes ligados ou busca rodando na Apify, atualiza sozinho
  const running =
    (dashboard?.searches.some((s) => s.status === "running") ?? false) ||
    (dashboard?.settings.active ?? false);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(refreshAll, 30000);
    return () => clearInterval(timer);
  }, [running, refreshAll]);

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

  async function handleLead(
    lead: SalesLead,
    data: { status?: SalesLeadStatus; archived?: boolean },
  ) {
    try {
      await updateSalesLead(token, lead.id, data);
      refreshAll();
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
  const answered = (
    ["respondeu", "demonstracao", "teste", "cliente"] as SalesLeadStatus[]
  ).reduce((sum, s) => sum + (dashboard.funnel[s] || 0), 0);
  const contacted =
    answered +
    (dashboard.funnel.contatado || 0) +
    (dashboard.funnel.perdido || 0);
  const attentionCount = dashboard.conversation_counts?.attention ?? 0;

  function showLeads(statuses: SalesLeadStatus[]) {
    setStatus(statuses.join(","));
    setArchived(false);
    setPage(1);
    setTab("leads");
  }

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 p-4 md:p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--ink)]">
            Agentes de vendas
          </h1>
          <p className="text-[13px] text-[var(--ink-soft)]">
            {dashboard.cities.join(" e ")} · guincho, locação, lanchonete e
            chaveiro
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SalesAgentControl
            view="bar"
            token={token}
            settings={dashboard.settings}
            onSaved={() => loadDashboard()}
          />
          <button
            type="button"
            onClick={refreshAll}
            aria-label="Atualizar"
            title="Atualizar"
            className="rounded-xl border border-[var(--border)] p-2.5 text-[var(--ink)] hover:bg-[var(--page)]"
          >
            <RefreshIcon className="h-4 w-4" />
          </button>
        </div>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
        {PAGE_TABS.map((t) => (
          <button
            type="button"
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px flex flex-none items-center gap-2 border-b-2 px-3.5 py-2.5 text-[13.5px] font-semibold transition ${
              tab === t.key
                ? "border-[var(--blue-600)] text-[var(--ink)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            {t.label}
            {t.key === "conversations" && attentionCount > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white tabular-nums">
                {attentionCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {message && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-[13px] text-[var(--ink)]">
          {message}
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-[12px] font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
          >
            Fechar
          </button>
        </div>
      )}

      {tab === "overview" && (
        <>
          {attentionCount > 0 && (
            <button
              type="button"
              onClick={() => setTab("conversations")}
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-left text-[13.5px] hover:bg-amber-500/10"
            >
              <span className="font-semibold text-[var(--ink)]">
                {attentionCount === 1
                  ? "1 conversa precisa de você"
                  : `${attentionCount} conversas precisam de você`}
              </span>
              <span className="text-[12.5px] font-semibold text-amber-600">
                Ver conversas →
              </span>
            </button>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="Meta de clientes"
              value={`${dashboard.clients} / ${dashboard.goal}`}
            >
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--page)]">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </Kpi>
            <Kpi
              label="Leads encontrados"
              value={String(dashboard.total)}
              hint={`${withWhatsapp} com celular`}
            />
            <Kpi
              label="Contatos hoje"
              value={`${dashboard.contacted_today} / ${dashboard.settings.daily_limit}`}
              hint={`das ${dashboard.settings.window_start} às ${dashboard.settings.window_end}`}
            />
            <Kpi
              label="Responderam"
              value={String(answered)}
              hint={
                contacted > 0
                  ? `${Math.round((answered / contacted) * 100)}% dos contatados`
                  : "ninguém contatado ainda"
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <section className={cardClass}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-[15px] font-bold text-[var(--ink)]">
                  Funil de vendas
                </h2>
                <span className="text-[11.5px] text-[var(--muted)]">
                  clique numa etapa para ver os leads
                </span>
              </div>
              <SalesFunnel funnel={dashboard.funnel} onSelect={showLeads} />
            </section>

            <div className="flex flex-col gap-4">
              <section className={cardClass}>
                <h2 className="mb-3 text-[15px] font-bold text-[var(--ink)]">
                  Próximas visitas
                </h2>
                <ul className="flex flex-col gap-2.5">
                  {dashboard.visits.map((lead) => (
                    <li key={lead.id}>
                      <button
                        type="button"
                        onClick={() => setOpenLeadId(lead.id)}
                        className="w-full text-left"
                      >
                        <p className="text-[13px] font-semibold text-[var(--ink)] hover:underline">
                          {formatDateTime(lead.visit_at)} · {lead.name}
                        </p>
                        <p className="truncate text-[12px] text-[var(--ink-soft)]">
                          {lead.contact_name ? `${lead.contact_name} · ` : ""}
                          {lead.address ||
                            [lead.district, lead.city]
                              .filter(Boolean)
                              .join(", ")}
                        </p>
                      </button>
                    </li>
                  ))}
                  {dashboard.visits.length === 0 && (
                    <li className="text-[13px] text-[var(--muted)]">
                      Nenhuma visita marcada.
                    </li>
                  )}
                </ul>
              </section>

              <section className={cardClass}>
                <h2 className="mb-2 text-[15px] font-bold text-[var(--ink)]">
                  Nichos
                </h2>
                <ul className="divide-y divide-[var(--border)]">
                  {dashboard.niches.map((n) => (
                    <li
                      key={n.key}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[var(--ink)]">
                          {n.label}
                        </p>
                        <p className="text-[12px] text-[var(--ink-soft)]">
                          {n.total} leads · {n.com_whatsapp} celular ·{" "}
                          {n.clientes} clientes
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!!searching}
                        onClick={() => handleSearch(n.key)}
                        className="flex flex-none items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--page)] disabled:opacity-60"
                      >
                        <SearchIcon className="h-3.5 w-3.5" />
                        {searching === n.key ? "…" : "Buscar"}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </>
      )}

      {tab === "conversations" && (
        <SalesConversations
          token={token}
          refreshKey={refreshKey}
          onOpen={setOpenLeadId}
          onChanged={() => loadDashboard()}
        />
      )}

      {tab === "leads" && (
        <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar nome, telefone, bairro"
              className={`${inputClass} mr-auto w-[240px]`}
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
              {status.includes(",") && (
                <option value={status}>Etapa do funil</option>
              )}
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
            <label className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={archived}
                onChange={(e) => {
                  setArchived(e.target.checked);
                  setPage(1);
                }}
              />
              Arquivados
            </label>
            <button
              type="button"
              disabled={!!searching}
              onClick={() => handleSearch()}
              className="flex items-center gap-2 rounded-xl bg-[var(--blue-600)] px-3.5 py-2 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              <SearchIcon className="h-4 w-4" />
              {searching === "all" ? "Iniciando…" : "Buscar leads"}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[11.5px] font-semibold text-[var(--muted)]">
                  <th className="py-2 pr-3">Empresa</th>
                  <th className="py-2 pr-3">Telefone</th>
                  <th className="py-2 pr-3">Local</th>
                  <th className="py-2 pr-3">Google</th>
                  <th className="py-2 pr-3">Situação</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {(leads?.data || []).map((lead) => (
                  <tr
                    key={lead.id}
                    className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--page)]"
                  >
                    <td className="max-w-[300px] py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => setOpenLeadId(lead.id)}
                        className="block max-w-full truncate text-left font-semibold text-[var(--ink)] hover:underline"
                      >
                        {lead.name}
                      </button>
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {lead.category || lead.niche}
                        {lead.is_bot ? " · robô" : ""}
                        {lead.agent_paused ? " · agente pausado" : ""}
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
                        <span className="text-[var(--muted)]">—</span>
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
                    <td className="py-2.5 pr-3">
                      <select
                        value={lead.status}
                        onChange={(e) =>
                          handleLead(lead, {
                            status: e.target.value as SalesLeadStatus,
                          })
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
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          handleLead(lead, { archived: !archived })
                        }
                        className="rounded-lg px-2 py-1 text-[12px] font-semibold text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                      >
                        {archived ? "Desarquivar" : "Arquivar"}
                      </button>
                    </td>
                  </tr>
                ))}
                {leads && leads.data.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-[13px] text-[var(--muted)]"
                    >
                      {archived
                        ? "Nenhum lead arquivado."
                        : "Nenhum lead com esses filtros."}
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
      )}

      {tab === "activity" && (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <section className={cardClass}>
            <h2 className="mb-3 text-[15px] font-bold text-[var(--ink)]">
              O que os agentes fizeram
            </h2>
            <ul className="flex max-h-[640px] flex-col divide-y divide-[var(--border)] overflow-y-auto">
              {dashboard.events.map((event) => (
                <li key={event.id} className="flex items-start gap-3 py-2.5">
                  <span
                    className={`mt-0.5 w-[72px] flex-none rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold ${AGENT_TONE[event.agent] || AGENT_TONE.voce}`}
                  >
                    {SALES_AGENT_LABELS[event.agent] || event.agent}
                  </span>
                  <p className="min-w-0 flex-1 text-[13px] text-[var(--ink)]">
                    {event.description}
                  </p>
                  <span className="flex-none text-[11.5px] text-[var(--muted)]">
                    {formatDateTime(event.created_at)}
                  </span>
                </li>
              ))}
              {dashboard.events.length === 0 && (
                <li className="py-2 text-[13px] text-[var(--muted)]">
                  Nada ainda.
                </li>
              )}
            </ul>
          </section>

          <section className={cardClass}>
            <h2 className="mb-1 text-[15px] font-bold text-[var(--ink)]">
              Buscas no Google Maps
            </h2>
            {dashboard.apify && (
              <p className="mb-3 text-[12px] text-[var(--ink-soft)]">
                Apify: US$ {dashboard.apify.used_usd.toFixed(2)} de US${" "}
                {dashboard.apify.limit_usd.toFixed(2)} no mês
              </p>
            )}
            <ul className="flex flex-col divide-y divide-[var(--border)]">
              {dashboard.searches.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 py-2 text-[12.5px]"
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
                <li className="py-2 text-[13px] text-[var(--muted)]">
                  Nenhuma busca feita.
                </li>
              )}
            </ul>
          </section>
        </div>
      )}

      {tab === "settings" && (
        <SalesAgentControl
          view="form"
          token={token}
          settings={dashboard.settings}
          onSaved={() => loadDashboard()}
        />
      )}

      {openLeadId && (
        <SalesLeadConversation
          token={token}
          leadId={openLeadId}
          onClose={() => setOpenLeadId(null)}
          onChanged={refreshAll}
        />
      )}
    </div>
  );
}
