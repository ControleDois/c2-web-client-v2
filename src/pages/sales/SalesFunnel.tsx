import type { SalesLeadStatus } from "../../lib/salesAgents";

// Funil acumulado: cada etapa conta quem chegou nela ou passou dela.
const STAGES: { label: string; statuses: SalesLeadStatus[]; color: string }[] = [
  {
    label: "Encontrados",
    statuses: [
      "novo",
      "contatado",
      "respondeu",
      "demonstracao",
      "teste",
      "cliente",
      "perdido",
      "nao_contatar",
    ],
    color: "#94a3b8",
  },
  {
    label: "Contatados",
    statuses: ["contatado", "respondeu", "demonstracao", "teste", "cliente", "perdido"],
    color: "#38bdf8",
  },
  {
    label: "Responderam",
    statuses: ["respondeu", "demonstracao", "teste", "cliente"],
    color: "#6366f1",
  },
  {
    label: "Demonstração",
    statuses: ["demonstracao", "teste", "cliente"],
    color: "#f59e0b",
  },
  { label: "Teste grátis", statuses: ["teste", "cliente"], color: "#8b5cf6" },
  { label: "Clientes", statuses: ["cliente"], color: "#10b981" },
];

export function SalesFunnel({
  funnel,
  onSelect,
}: {
  funnel: Record<SalesLeadStatus, number>;
  onSelect?: (statuses: SalesLeadStatus[]) => void;
}) {
  const values = STAGES.map((stage) =>
    stage.statuses.reduce((sum, s) => sum + (funnel[s] || 0), 0),
  );
  const top = Math.max(values[0], 1);

  return (
    <div className="flex flex-col gap-1.5">
      {STAGES.map((stage, index) => {
        const value = values[index];
        const width = Math.max((value / top) * 100, value > 0 ? 6 : 2);
        const previous = index > 0 ? values[index - 1] : null;
        const rate =
          previous && previous > 0 ? Math.round((value / previous) * 100) : null;
        return (
          <button
            type="button"
            key={stage.label}
            onClick={() => onSelect?.(stage.statuses)}
            className="group grid grid-cols-[110px_1fr_92px] items-center gap-3 rounded-lg px-1 py-1 text-left hover:bg-[var(--page)]"
          >
            <span className="text-[12.5px] font-semibold text-[var(--ink-soft)]">
              {stage.label}
            </span>
            <span className="flex justify-center">
              <span
                className="flex h-8 items-center justify-center rounded-md text-[13px] font-bold tabular-nums text-white transition-all"
                style={{ width: `${width}%`, backgroundColor: stage.color }}
              >
                {value}
              </span>
            </span>
            <span className="text-right text-[11.5px] tabular-nums text-[var(--muted)]">
              {rate === null ? "" : `${rate}% da etapa anterior`}
            </span>
          </button>
        );
      })}
    </div>
  );
}
