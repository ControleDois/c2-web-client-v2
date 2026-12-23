import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import {
  SALES_STATUS_LABELS,
  fetchSalesLead,
  formatPhoneBr,
  setSalesLeadAgent,
  type SalesLeadDetail,
} from "../../lib/salesAgents";
import { CloseIcon, WhatsappIcon } from "../../components/icons";

const AUTHOR_LABEL = { lead: "Cliente", agente: "Agente", voce: "Você" };

// Conversa do lead com o agente (e com você), com os botões de pausar/retomar o agente.
export function SalesLeadConversation({
  token,
  leadId,
  onClose,
  onChanged,
}: {
  token: string;
  leadId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<SalesLeadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetchSalesLead(token, leadId)
      .then(setDetail)
      .catch((err) =>
        setError(
          err instanceof ApiError
            ? err.message
            : "Não foi possível abrir a conversa.",
        ),
      );
  }, [token, leadId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  async function act(data: {
    agentPaused?: boolean;
    resolved?: boolean;
    archived?: boolean;
  }) {
    setBusy(true);
    try {
      await setSalesLeadAgent(token, leadId, data);
      load();
      onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Não foi possível alterar.",
      );
    } finally {
      setBusy(false);
    }
  }

  const lead = detail?.lead;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-[520px] flex-col bg-[var(--surface)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-[var(--border)] p-4">
          <div className="mr-auto min-w-0">
            <p className="truncate text-[15px] font-bold text-[var(--ink)]">
              {lead?.name || "Carregando…"}
            </p>
            {lead && (
              <p className="text-[12px] text-[var(--ink-soft)]">
                {SALES_STATUS_LABELS[lead.status]}
                {lead.contact_name ? ` · ${lead.contact_name}` : ""} ·{" "}
                {formatPhoneBr(lead.phone)}
                {lead.visit_at
                  ? ` · visita ${formatDateTime(lead.visit_at)}`
                  : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 hover:bg-[var(--page)]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {lead && (
          <div className="flex flex-wrap gap-2 border-b border-[var(--border)] p-3">
            {lead.agent_paused ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ agentPaused: false })}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-60"
              >
                Devolver para o agente
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ agentPaused: true })}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-60"
              >
                Pausar agente nesta conversa
              </button>
            )}
            {lead.needs_attention && (
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ resolved: true })}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink)] disabled:opacity-60"
              >
                Marcar como resolvido
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => act({ archived: !lead.archived_at })}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] disabled:opacity-60"
            >
              {lead.archived_at ? "Desarquivar" : "Arquivar"}
            </button>
            {lead.phone && (
              <a
                href={`https://wa.me/${lead.phone}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-semibold text-emerald-600"
              >
                <WhatsappIcon className="h-3.5 w-3.5" /> Abrir no WhatsApp
              </a>
            )}
          </div>
        )}

        {lead?.needs_attention && lead.attention_reason && (
          <div className="mx-3 mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12.5px] text-[var(--ink)]">
            <strong>Precisa de você:</strong> {lead.attention_reason}
          </div>
        )}
        {error && (
          <p className="px-4 pt-3 text-[13px] text-[var(--red-500)]">{error}</p>
        )}

        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
          {(detail?.messages || []).map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.author === "lead" ? "items-start" : "items-end"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] whitespace-pre-wrap ${
                  m.author === "lead"
                    ? "bg-[var(--page)] text-[var(--ink)]"
                    : m.author === "voce"
                      ? "bg-sky-500/15 text-[var(--ink)]"
                      : "bg-emerald-500/15 text-[var(--ink)]"
                }`}
              >
                {m.body}
              </div>
              <span className="mt-0.5 text-[10.5px] text-[var(--muted)]">
                {AUTHOR_LABEL[m.author]} · {formatDateTime(m.created_at)}
              </span>
            </div>
          ))}
          {detail && detail.messages.length === 0 && (
            <p className="text-center text-[13px] text-[var(--muted)]">
              Ainda não teve conversa com este lead.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
