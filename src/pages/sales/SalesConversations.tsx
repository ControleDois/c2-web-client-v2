import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import {
  SALES_STATUS_LABELS,
  fetchSalesConversations,
  setSalesLeadAgent,
  type SalesConversationList,
  type SalesConversationRow,
  type SalesConversationTab,
} from "../../lib/salesAgents";

const TABS: { key: SalesConversationTab; label: string; empty: string }[] = [
  {
    key: "attention",
    label: "Precisa de você",
    empty: "Nada esperando você agora.",
  },
  {
    key: "active",
    label: "Em andamento",
    empty: "Nenhuma conversa em andamento.",
  },
  { key: "bots", label: "Robôs", empty: "Nenhum atendimento automático." },
  { key: "archived", label: "Arquivadas", empty: "Nada arquivado." },
];

const AUTHOR_PREFIX = { lead: "", agente: "Agente: ", voce: "Você: " };

function preview(row: SalesConversationRow, tab: SalesConversationTab) {
  if (tab === "attention" && row.attention_reason && !row.is_bot) {
    return row.attention_reason;
  }
  if (!row.last_message) return "Sem mensagens";
  return `${row.last_author ? AUTHOR_PREFIX[row.last_author] : ""}${row.last_message}`;
}

// Conversas do agente de vendas em abas, uma linha por contato, com resolver e arquivar.
export function SalesConversations({
  token,
  refreshKey,
  onOpen,
  onChanged,
}: {
  token: string;
  refreshKey: number;
  onOpen: (leadId: string) => void;
  onChanged: () => void;
}) {
  const [tab, setTab] = useState<SalesConversationTab>("attention");
  const [list, setList] = useState<SalesConversationList | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    return fetchSalesConversations(token, tab)
      .then((result) => {
        setList(result);
        setError(null);
      })
      .catch((err) =>
        setError(
          err instanceof ApiError
            ? err.message
            : "Não foi possível carregar as conversas.",
        ),
      );
  }, [token, tab]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function act(
    row: SalesConversationRow,
    data: { resolved?: boolean; archived?: boolean },
  ) {
    setBusyId(row.id);
    try {
      await setSalesLeadAgent(token, row.id, data);
      await load();
      onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Não foi possível alterar.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const current = TABS.find((t) => t.key === tab)!;
  const rows = list?.data || [];

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex flex-wrap gap-1 border-b border-[var(--border)] px-3 pt-3">
        {TABS.map((t) => {
          const count = list?.counts[t.key] ?? 0;
          const active = tab === t.key;
          return (
            <button
              type="button"
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-[13px] font-semibold transition ${
                active
                  ? "border-[var(--blue-600)] text-[var(--ink)]"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {t.label}
              <span
                className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                  active && t.key === "attention" && count > 0
                    ? "bg-amber-500 text-white"
                    : "bg-[var(--page)] text-[var(--ink-soft)]"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <p className="px-4 pt-3 text-[13px] text-[var(--red-500)]">{error}</p>
      )}

      <ul className="divide-y divide-[var(--border)]">
        {rows.map((row) => (
          <li
            key={row.id}
            className="group flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--page)]"
          >
            <button
              type="button"
              onClick={() => onOpen(row.id)}
              className="flex min-w-0 flex-1 flex-col text-left"
            >
              <span className="flex items-center gap-2">
                <span className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                  {row.name}
                </span>
                <span className="flex-none rounded-md bg-[var(--page)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--ink-soft)] group-hover:bg-[var(--surface)]">
                  {SALES_STATUS_LABELS[row.status]}
                </span>
              </span>
              <span className="truncate text-[12.5px] text-[var(--ink-soft)]">
                {preview(row, tab)}
              </span>
            </button>
            <span className="hidden flex-none text-[11.5px] text-[var(--muted)] sm:block">
              {row.last_contact_at ? formatDateTime(row.last_contact_at) : ""}
            </span>
            <div className="flex flex-none gap-1.5">
              {tab === "attention" && (
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => act(row, { resolved: true })}
                  className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--surface)] disabled:opacity-50"
                >
                  Resolvido
                </button>
              )}
              <button
                type="button"
                disabled={busyId === row.id}
                onClick={() => act(row, { archived: tab !== "archived" })}
                className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[12px] font-semibold text-[var(--ink-soft)] hover:bg-[var(--surface)] disabled:opacity-50"
              >
                {tab === "archived" ? "Desarquivar" : "Arquivar"}
              </button>
            </div>
          </li>
        ))}
        {list && rows.length === 0 && (
          <li className="px-4 py-10 text-center text-[13px] text-[var(--muted)]">
            {current.empty}
          </li>
        )}
      </ul>
    </section>
  );
}
