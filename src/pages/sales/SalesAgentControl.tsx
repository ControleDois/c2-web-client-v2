import { useEffect, useState } from "react";
import { ApiError } from "../../lib/api";
import {
  fetchSalesWhatsapps,
  updateSalesSettings,
  type SalesSettings,
  type SalesWhatsapp,
} from "../../lib/salesAgents";

const inputClass =
  "w-full rounded-xl bg-[var(--page)] px-3 py-2 text-[13px] text-[var(--ink)] ring-1 ring-transparent focus:outline-none focus:ring-[var(--blue-300)]";

const DAYS = [
  { value: 1, label: "Seg" },
  { value: 2, label: "Ter" },
  { value: 3, label: "Qua" },
  { value: 4, label: "Qui" },
  { value: 5, label: "Sex" },
  { value: 6, label: "Sáb" },
  { value: 7, label: "Dom" },
];

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11.5px] font-semibold text-[var(--muted)]">
        {label}
      </span>
      {children}
    </label>
  );
}

// Barra com os interruptores (agentes e respostas da IA) e o formulário de regras: WhatsApp
// usado, limite diário, janela dos primeiros contatos e horário/dias das visitas.
export function SalesAgentControl({
  token,
  settings,
  onSaved,
  view,
}: {
  token: string;
  settings: SalesSettings;
  onSaved: () => void;
  view: "bar" | "form";
}) {
  const [whatsapps, setWhatsapps] = useState<SalesWhatsapp[]>([]);
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => setForm(settings), [settings]);
  useEffect(() => {
    fetchSalesWhatsapps(token)
      .then(setWhatsapps)
      .catch(() => setWhatsapps([]));
  }, [token]);

  const set = <K extends keyof SalesSettings>(
    key: K,
    value: SalesSettings[K],
  ) => setForm((f) => ({ ...f, [key]: value }));

  async function save(extra: { active?: boolean; aiReplies?: boolean } = {}) {
    setSaving(true);
    setMessage(null);
    try {
      await updateSalesSettings(token, {
        whatsappId: form.whatsapp_id,
        ownerName: form.owner_name,
        ownerPhone: form.owner_phone || "",
        dailyLimit: Number(form.daily_limit),
        windowStart: form.window_start,
        windowEnd: form.window_end,
        visitStart: form.visit_start,
        visitEnd: form.visit_end,
        visitMinutes: Number(form.visit_minutes),
        visitBufferMinutes: Number(form.visit_buffer_minutes),
        workDays: form.work_days,
        ...extra,
      });
      setMessage(
        extra.aiReplies !== undefined
          ? extra.aiReplies
            ? "Respostas da IA ligadas."
            : "Respostas da IA desligadas: você responde."
          : extra.active === undefined
            ? "Configuração salva."
            : extra.active
              ? "Agentes ligados."
              : "Agentes desligados.",
      );
      onSaved();
    } catch (err) {
      setMessage(
        err instanceof ApiError ? err.message : "Não foi possível salvar.",
      );
    } finally {
      setSaving(false);
    }
  }

  const whatsapp = whatsapps.find((w) => w.id === settings.whatsapp_id);

  if (view === "bar") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Toggle
          on={settings.active}
          disabled={saving}
          label="Agentes"
          hint={
            settings.active
              ? `ligados · até ${settings.daily_limit} contatos/dia`
              : "desligados"
          }
          onClick={() => save({ active: !settings.active })}
        />
        <Toggle
          on={settings.ai_replies}
          disabled={saving}
          label="Respostas da IA"
          hint={settings.ai_replies ? "a IA responde" : "você responde"}
          onClick={() => save({ aiReplies: !settings.ai_replies })}
        />
        {message && (
          <span className="text-[12px] text-[var(--ink-soft)]">{message}</span>
        )}
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div>
        <p className="text-[15px] font-bold text-[var(--ink)]">Configuração</p>
        <p className="text-[12.5px] text-[var(--ink-soft)]">
          {whatsapp
            ? `WhatsApp ${whatsapp.name} (${whatsapp.phone})`
            : "Escolha o WhatsApp que os agentes vão usar"}
          . Com as respostas da IA desligadas, o agente só manda a primeira
          mensagem e quem responde é você.
        </p>
      </div>
      {message && (
        <p className="text-[12.5px] text-[var(--ink-soft)]">{message}</p>
      )}
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="WhatsApp usado pelos agentes">
            <select
              value={form.whatsapp_id || ""}
              onChange={(e) => set("whatsapp_id", e.target.value || null)}
              className={inputClass}
            >
              <option value="">Escolha…</option>
              {whatsapps.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.phone})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Seu nome (como o agente assina)">
            <input
              value={form.owner_name}
              onChange={(e) => set("owner_name", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Celular para os avisos do agente">
            <input
              value={form.owner_phone || ""}
              onChange={(e) => set("owner_phone", e.target.value)}
              placeholder="65 99999-9999"
              className={inputClass}
            />
          </Field>
          <Field label="Primeiros contatos por dia">
            <input
              type="number"
              min={0}
              max={60}
              value={form.daily_limit}
              onChange={(e) => set("daily_limit", Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Primeiros contatos a partir de">
            <input
              type="time"
              value={form.window_start}
              onChange={(e) => set("window_start", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Primeiros contatos até">
            <input
              type="time"
              value={form.window_end}
              onChange={(e) => set("window_end", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Visitas a partir de">
            <input
              type="time"
              value={form.visit_start}
              onChange={(e) => set("visit_start", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Visitas até">
            <input
              type="time"
              value={form.visit_end}
              onChange={(e) => set("visit_end", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Duração da visita (min)">
            <input
              type="number"
              min={15}
              value={form.visit_minutes}
              onChange={(e) => set("visit_minutes", Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Folga entre visitas (min)">
            <input
              type="number"
              min={0}
              value={form.visit_buffer_minutes}
              onChange={(e) =>
                set("visit_buffer_minutes", Number(e.target.value))
              }
              className={inputClass}
            />
          </Field>
          <div className="flex flex-col gap-1 md:col-span-2">
            <span className="text-[11.5px] font-semibold text-[var(--muted)]">
              Dias de contato e de visita
            </span>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d) => {
                const on = form.work_days.includes(d.value);
                return (
                  <button
                    type="button"
                    key={d.value}
                    onClick={() =>
                      set(
                        "work_days",
                        on
                          ? form.work_days.filter((x) => x !== d.value)
                          : [...form.work_days, d.value].sort(),
                      )
                    }
                    className={`rounded-lg px-2.5 py-1.5 text-[12px] font-semibold ${
                      on
                        ? "bg-[var(--blue-600)] text-white"
                        : "bg-[var(--page)] text-[var(--ink-soft)]"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-end md:col-span-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => save()}
              className="rounded-xl bg-[var(--blue-600)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              Salvar configuração
            </button>
          </div>
        </div>
    </section>
  );
}

function Toggle({
  on,
  label,
  hint,
  disabled,
  onClick,
}: {
  on: boolean;
  label: string;
  hint: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1.5 pr-3 pl-2 text-left hover:bg-[var(--page)] disabled:opacity-60"
    >
      <span
        className={`relative h-5 w-9 flex-none rounded-full transition ${on ? "bg-emerald-500" : "bg-[var(--border)]"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`}
        />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[12.5px] font-semibold text-[var(--ink)]">
          {label}
        </span>
        <span className="text-[11px] text-[var(--muted)]">{hint}</span>
      </span>
    </button>
  );
}
