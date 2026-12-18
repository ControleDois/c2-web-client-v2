import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../lib/api";
import { formatDateTime } from "../lib/format";
import {
  fetchCompanyWhatsapps,
  WHATSAPP_STATUS_CONNECTED,
  type CompanyWhatsappRecord,
} from "../lib/companyWhatsapp";
import {
  RECURRENCE_LABELS,
  STATUS_POST_SITUATION,
  WEEKDAY_LABELS,
  createStatusPost,
  deleteStatusPost,
  describeRecurrence,
  fetchStatusPostViews,
  fetchStatusPosts,
  updateStatusPost,
  type WhatsappStatusPost,
  type WhatsappStatusView,
} from "../lib/whatsappStatus";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  CloseIcon,
  EyeIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "../components/icons";
import type { AuthCompany, AuthSession } from "../lib/auth";

interface WhatsappStatusPageProps {
  session: AuthSession;
  company: AuthCompany;
}

const inputClass =
  "w-full rounded-xl bg-[var(--page)] px-3.5 py-2.5 text-[14px] text-[var(--ink)] ring-1 ring-transparent focus:outline-none focus:ring-[var(--blue-300)]";

interface FormState {
  id?: string;
  whatsappId: string;
  title: string;
  caption: string;
  active: boolean;
  recurrenceType: number;
  scheduleDate: string;
  recurrenceTime: string;
  recurrenceDayOfWeek: number;
  recurrenceDayOfMonth: number;
  file: File | null;
  previewUrl: string | null;
  previewType: "image" | "video";
}

function localInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function emptyForm(whatsappId: string): FormState {
  const inOneHour = new Date(Date.now() + 60 * 60 * 1000);
  return {
    whatsappId,
    title: "",
    caption: "",
    active: true,
    recurrenceType: 1,
    scheduleDate: localInputValue(inOneHour),
    recurrenceTime: "08:00",
    recurrenceDayOfWeek: 1,
    recurrenceDayOfMonth: 1,
    file: null,
    previewUrl: null,
    previewType: "image",
  };
}

// Status do WhatsApp: publica imagem ou vídeo no status (stories) do número conectado, uma vez
// ou todo dia/semana/mês, e mostra quem visualizou.
export function WhatsappStatusPage({
  session,
  company,
}: WhatsappStatusPageProps) {
  const token = session.token.token;
  const [posts, setPosts] = useState<WhatsappStatusPost[]>([]);
  const [whatsapps, setWhatsapps] = useState<CompanyWhatsappRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [situation, setSituation] = useState("");

  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<WhatsappStatusPost | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewsOf, setViewsOf] = useState<WhatsappStatusPost | null>(null);
  const [views, setViews] = useState<WhatsappStatusView[] | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      fetchStatusPosts(token, company.id, { search, status: situation }),
      fetchCompanyWhatsapps(token, company.id, { limit: 50 }),
    ])
      .then(([postsResult, whatsappsResult]) => {
        setPosts(postsResult.data);
        setWhatsapps(whatsappsResult.data.filter((w) => !w.official_whatsapp));
      })
      .catch((err) =>
        setError(
          err instanceof ApiError
            ? err.message
            : "Não foi possível carregar os status.",
        ),
      )
      .finally(() => setLoading(false));
  }, [token, company.id, search, situation]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!viewsOf) return;
    setViews(null);
    fetchStatusPostViews(token, viewsOf.id)
      .then(setViews)
      .catch(() => setViews([]));
  }, [token, viewsOf]);

  const disconnected = whatsapps.filter(
    (w) => Number(w.status) !== WHATSAPP_STATUS_CONNECTED,
  );
  const usedDisconnected = disconnected.filter((w) =>
    posts.some(
      (p) => p.whatsapp_id === w.id && [1, 2].includes(Number(p.status)),
    ),
  );

  function openCreate() {
    setFormError(null);
    setForm(emptyForm(whatsapps[0]?.id || ""));
  }

  function openEdit(post: WhatsappStatusPost) {
    setFormError(null);
    setForm({
      id: post.id,
      whatsappId: post.whatsapp_id,
      title: post.title,
      caption: post.caption || "",
      active: Number(post.status) !== 0,
      recurrenceType: Number(post.recurrence_type),
      scheduleDate: localInputValue(new Date(post.schedule_date)),
      recurrenceTime: post.recurrence_time || "08:00",
      recurrenceDayOfWeek: post.recurrence_day_of_week ?? 1,
      recurrenceDayOfMonth: post.recurrence_day_of_month ?? 1,
      file: null,
      previewUrl: post.file_url,
      previewType: post.media_type,
    });
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

  function handleFile(file: File | null) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setFormError("O arquivo pode ter no máximo 25 MB.");
      return;
    }
    setForm((f) =>
      f
        ? {
            ...f,
            file,
            previewUrl: URL.createObjectURL(file),
            previewType: file.type.startsWith("video") ? "video" : "image",
          }
        : f,
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    if (!form.whatsappId) return setFormError("Escolha o WhatsApp.");
    if (!form.title.trim()) return setFormError("Dê um título para o status.");
    if (!form.id && !form.file)
      return setFormError("Escolha a imagem ou o vídeo.");

    setSaving(true);
    setFormError(null);
    const payload = {
      companyId: company.id,
      whatsappId: form.whatsappId,
      title: form.title.trim(),
      caption: form.caption,
      status: form.active ? 1 : 0,
      recurrenceType: form.recurrenceType,
      scheduleDate:
        form.recurrenceType === 0
          ? new Date(form.scheduleDate).toISOString()
          : undefined,
      recurrenceTime:
        form.recurrenceType !== 0 ? form.recurrenceTime : undefined,
      recurrenceDayOfWeek:
        form.recurrenceType === 2 ? form.recurrenceDayOfWeek : undefined,
      recurrenceDayOfMonth:
        form.recurrenceType === 3 ? form.recurrenceDayOfMonth : undefined,
      file: form.file,
    };
    try {
      if (form.id) await updateStatusPost(token, form.id, payload);
      else await createStatusPost(token, payload);
      setForm(null);
      load();
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível salvar o status.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteStatusPost(token, toDelete.id);
      setToDelete(null);
      load();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Não foi possível excluir.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold tracking-wide text-[var(--blue-700)] uppercase">
            WhatsApp
          </p>
          <h1 className="mt-0.5 text-[22px] font-bold tracking-tight text-[var(--ink)]">
            Status do WhatsApp
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={!whatsapps.length}
          className="flex items-center gap-2 rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[var(--blue-700)] disabled:opacity-60"
        >
          <PlusIcon className="h-4 w-4" />
          Novo status
        </button>
      </div>

      {usedDisconnected.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-[13.5px] text-[var(--ink)]">
          <strong>WhatsApp desconectado:</strong>{" "}
          {usedDisconnected.map((w) => `${w.name} (${w.phone})`).join(", ")}. Os
          status agendados nele não estão sendo publicados. Reconecte lendo o QR
          Code em <strong>WhatsApp API</strong>.
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-[var(--red-100)] p-4 text-[13.5px] font-medium text-[var(--red-500)]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por título ou legenda"
          className={`${inputClass} max-w-[320px]`}
        />
        <select
          value={situation}
          onChange={(e) => setSituation(e.target.value)}
          className={`${inputClass} max-w-[200px]`}
        >
          <option value="">Todas as situações</option>
          {Object.entries(STATUS_POST_SITUATION).map(([value, s]) => (
            <option key={value} value={value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {loading && !posts.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-2xl bg-[var(--surface)]"
            />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-10 text-center text-[13.5px] text-[var(--muted)]">
          Nenhum status cadastrado.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {posts.map((post) => {
            const situationInfo =
              STATUS_POST_SITUATION[Number(post.status)] ||
              STATUS_POST_SITUATION[0];
            const editable = [0, 1, 3, 5].includes(Number(post.status));
            return (
              <div
                key={post.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="relative h-44 bg-[var(--page)]">
                  {post.media_type === "video" ? (
                    <video
                      src={post.file_url}
                      className="h-full w-full object-cover"
                      muted
                    />
                  ) : (
                    <img
                      src={post.file_url}
                      alt={post.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  )}
                  <span
                    className={`absolute top-2 left-2 rounded-md px-2 py-0.5 text-[11.5px] font-bold ${situationInfo.tone}`}
                  >
                    {situationInfo.label}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3.5">
                  <p className="font-bold text-[var(--ink)]">{post.title}</p>
                  {post.caption && (
                    <p className="line-clamp-2 text-[12.5px] text-[var(--ink-soft)]">
                      {post.caption}
                    </p>
                  )}
                  <p className="text-[12px] text-[var(--muted)]">
                    {describeRecurrence(post)} ·{" "}
                    {post.whatsapp?.name || "WhatsApp"}
                  </p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Próxima: {formatDateTime(post.schedule_date)}
                    {post.publish_date
                      ? ` · Última: ${formatDateTime(post.publish_date)}`
                      : ""}
                  </p>
                  {post.last_error && (
                    <p className="rounded-lg bg-rose-500/10 px-2 py-1 text-[12px] text-rose-600">
                      {post.last_error}
                    </p>
                  )}
                  <div className="mt-auto flex items-center gap-1.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setViewsOf(post)}
                      className="mr-auto flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] hover:bg-[var(--page)]"
                    >
                      <EyeIcon className="h-4 w-4" /> {post.views_count || 0}{" "}
                      visualizações
                    </button>
                    {editable && (
                      <button
                        type="button"
                        onClick={() => openEdit(post)}
                        aria-label="Editar"
                        className="rounded-lg p-2 text-[var(--ink-soft)] hover:bg-[var(--page)]"
                      >
                        <PencilIcon className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setToDelete(post)}
                      aria-label="Excluir"
                      className="rounded-lg p-2 text-[var(--red-500)] hover:bg-[var(--page)]"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !saving && setForm(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-[560px] flex-col gap-3 overflow-y-auto rounded-2xl bg-[var(--surface)] p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-[var(--ink)]">
                {form.id ? "Editar status" : "Novo status"}
              </h2>
              <button
                type="button"
                onClick={() => setForm(null)}
                aria-label="Fechar"
                className="rounded-lg p-1.5 hover:bg-[var(--page)]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[var(--muted)]">
                WhatsApp
              </span>
              <select
                value={form.whatsappId}
                onChange={(e) => setField("whatsappId", e.target.value)}
                className={inputClass}
              >
                {whatsapps.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.phone})
                    {Number(w.status) !== WHATSAPP_STATUS_CONNECTED
                      ? " — desconectado"
                      : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[var(--muted)]">
                Título (só para você identificar)
              </span>
              <input
                value={form.title}
                onChange={(e) => setField("title", e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[var(--muted)]">
                Legenda (aparece no status)
              </span>
              <textarea
                value={form.caption}
                onChange={(e) => setField("caption", e.target.value)}
                rows={3}
                className={inputClass}
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[var(--muted)]">
                Imagem ou vídeo
              </span>
              {form.previewUrl && (
                <div className="h-48 overflow-hidden rounded-xl bg-[var(--page)]">
                  {form.previewType === "video" ? (
                    <video
                      src={form.previewUrl}
                      className="h-full w-full object-contain"
                      controls
                    />
                  ) : (
                    <img
                      src={form.previewUrl}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  )}
                </div>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
                className="text-[13px] text-[var(--ink-soft)]"
              />
              <span className="text-[11.5px] text-[var(--muted)]">
                JPG, PNG, WEBP ou MP4 até 25 MB. Imagens menores (até 1 MB)
                costumam publicar com menos falha.
              </span>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[var(--muted)]">
                Quando publicar
              </span>
              <select
                value={form.recurrenceType}
                onChange={(e) =>
                  setField("recurrenceType", Number(e.target.value))
                }
                className={inputClass}
              >
                {Object.entries(RECURRENCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            {form.recurrenceType === 0 ? (
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-[var(--muted)]">
                  Data e hora
                </span>
                <input
                  type="datetime-local"
                  value={form.scheduleDate}
                  onChange={(e) => setField("scheduleDate", e.target.value)}
                  className={inputClass}
                />
              </label>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {form.recurrenceType === 2 && (
                  <label className="flex flex-col gap-1">
                    <span className="text-[12px] font-semibold text-[var(--muted)]">
                      Dia da semana
                    </span>
                    <select
                      value={form.recurrenceDayOfWeek}
                      onChange={(e) =>
                        setField("recurrenceDayOfWeek", Number(e.target.value))
                      }
                      className={inputClass}
                    >
                      {WEEKDAY_LABELS.map((label, index) => (
                        <option key={label} value={index}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {form.recurrenceType === 3 && (
                  <label className="flex flex-col gap-1">
                    <span className="text-[12px] font-semibold text-[var(--muted)]">
                      Dia do mês
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={form.recurrenceDayOfMonth}
                      onChange={(e) =>
                        setField("recurrenceDayOfMonth", Number(e.target.value))
                      }
                      className={inputClass}
                    />
                  </label>
                )}
                <label className="flex flex-col gap-1">
                  <span className="text-[12px] font-semibold text-[var(--muted)]">
                    Horário
                  </span>
                  <input
                    type="time"
                    value={form.recurrenceTime}
                    onChange={(e) => setField("recurrenceTime", e.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
            )}

            <label className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink)]">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setField("active", e.target.checked)}
              />
              Ativo (desmarque para pausar sem excluir)
            </label>

            {formError && (
              <p className="text-[13px] text-[var(--red-500)]">{formError}</p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-[13.5px] font-semibold text-[var(--ink)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white hover:bg-[var(--blue-700)] disabled:opacity-60"
              >
                {saving ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {viewsOf && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30"
          onClick={() => setViewsOf(null)}
        >
          <div
            className="flex h-full w-full max-w-[420px] flex-col bg-[var(--surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] p-4">
              <div>
                <p className="font-bold text-[var(--ink)]">{viewsOf.title}</p>
                <p className="text-[12px] text-[var(--muted)]">
                  Quem visualizou
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewsOf(null)}
                aria-label="Fechar"
                className="rounded-lg p-1.5 hover:bg-[var(--page)]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <ul className="flex flex-1 flex-col overflow-y-auto">
              {views === null && (
                <li className="p-4 text-[13px] text-[var(--muted)]">
                  Carregando…
                </li>
              )}
              {views?.length === 0 && (
                <li className="p-4 text-[13px] text-[var(--muted)]">
                  Ninguém visualizou ainda.
                </li>
              )}
              {views?.map((view) => (
                <li
                  key={view.id}
                  className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5 text-[13px]"
                >
                  <span className="text-[var(--ink)]">
                    {view.contact?.name || view.name || view.phone}
                  </span>
                  <span className="text-[12px] text-[var(--muted)]">
                    {formatDateTime(view.viewed_at)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir status"
        message={
          toDelete
            ? `Excluir "${toDelete.title}"? Ele para de ser publicado.`
            : ""
        }
        confirmLabel="Excluir"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
