import { useCallback, useEffect, useState } from "react";
import {
  fetchPurchaseNotes,
  fetchPurchaseNoteScanJobs,
  retryPurchaseNoteScanJob,
  scanPurchaseNote,
  toNumber,
  type PurchaseNote,
  type PurchaseNoteScanJob,
  type PurchaseNoteStatusFilter,
} from "../lib/purchaseNotes";
import { PurchaseNoteReview } from "./purchase/PurchaseNoteReview";
import { ApiError } from "../lib/api";
import { formatCurrency, formatDate, formatDateTime } from "../lib/format";
import { BarcodeScanner, scanFeedback } from "../components/BarcodeScanner";
import { MonthFilterBar } from "../components/MonthFilterBar";
import {
  CloseIcon,
  QrCodeIcon,
  RefreshIcon,
  SearchIcon,
} from "../components/icons";
import type { AuthCompany, AuthSession } from "../lib/auth";

interface PurchaseNotesPageProps {
  session: AuthSession;
  company: AuthCompany;
}

const PAGE_SIZE = 20;

const STATUS_TABS: { value: PurchaseNoteStatusFilter; label: string }[] = [
  { value: "pending", label: "Pendentes" },
  { value: "entered", label: "Com entrada" },
  { value: "", label: "Todas" },
];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

function pendingItems(note: PurchaseNote) {
  return (note.products || []).filter(
    (item) => !item.product_id && !item.product,
  );
}

// Link do QR Code da NFC-e: endereço da consulta pública da SEFAZ (com o parâmetro "p").
function looksLikeNfceUrl(value: string) {
  return /^https?:\/\/\S+/i.test(value.trim());
}

export function PurchaseNotesPage({
  session,
  company,
}: PurchaseNotesPageProps) {
  const token = session.token.token;
  const [notes, setNotes] = useState<PurchaseNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<PurchaseNoteStatusFilter>("pending");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [jobs, setJobs] = useState<PurchaseNoteScanJob[]>([]);
  const [scanOpen, setScanOpen] = useState(false);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPurchaseNotes(token, company.id, {
      search,
      page,
      limit: PAGE_SIZE,
      status,
      month: dateFrom.slice(0, 7),
    })
      .then((res) => {
        if (cancelled) return;
        setNotes(res.data);
        setLastPage(res.meta?.last_page ?? 1);
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            errorMessage(err, "Não foi possível carregar as notas de entrada."),
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, company.id, search, page, status, dateFrom, reloadKey]);

  const loadJobs = useCallback(() => {
    return fetchPurchaseNoteScanJobs(token, company.id, 10)
      .then((list) => {
        setJobs((previous) => {
          // Uma leitura que estava na fila e ficou pronta: atualiza a lista de notas.
          const finished = list.some(
            (job) =>
              job.status === 2 &&
              previous.some((old) => old.id === job.id && old.status !== 2),
          );
          if (finished) setReloadKey((key) => key + 1);
          return list;
        });
      })
      .catch(() => undefined);
  }, [token, company.id]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  // Enquanto houver leitura na fila, confere de tempos em tempos (a SEFAZ pode demorar a liberar).
  const activeJobs = jobs.filter((job) => job.status === 0 || job.status === 1);
  useEffect(() => {
    if (!activeJobs.length) return;
    const timer = window.setInterval(() => void loadJobs(), 8000);
    return () => window.clearInterval(timer);
  }, [activeJobs.length, loadJobs]);

  const visibleJobs = jobs.filter((job) => job.status !== 2);

  async function handleScanned(url: string) {
    const job = await scanPurchaseNote(token, company.id, url.trim());
    setScanOpen(false);
    if (job.status === 2 && job.purchase_note_id) {
      setNotice("Essa nota já tinha sido lida. Abrindo a nota.");
      setOpenNoteId(job.purchase_note_id);
    } else {
      setNotice(
        "Nota enviada para leitura. Ela aparece aqui assim que a SEFAZ liberar a consulta.",
      );
    }
    void loadJobs();
  }

  async function handleRetry(job: PurchaseNoteScanJob) {
    try {
      await retryPurchaseNoteScanJob(token, company.id, job.id);
      void loadJobs();
    } catch (err) {
      setError(errorMessage(err, "Não foi possível tentar de novo."));
    }
  }

  if (openNoteId) {
    return (
      <PurchaseNoteReview
        session={session}
        company={company}
        noteId={openNoteId}
        onBack={() => setOpenNoteId(null)}
        onChanged={() => setReloadKey((key) => key + 1)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold tracking-wide text-[var(--blue-700)] uppercase">
            Compras
          </p>
          <h1 className="mt-0.5 text-[22px] font-bold tracking-tight text-[var(--ink)]">
            Notas de entrada
          </h1>
          <p className="mt-1 max-w-[760px] text-[13px] text-[var(--ink-soft)]">
            Leia o QR Code do cupom (NFC-e) pelo celular ou importe pelo
            Manifesto. Confira os produtos de cada item e dê entrada para somar
            no estoque.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScanOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[var(--blue-700)]"
        >
          <QrCodeIcon className="h-4 w-4" />
          Ler QR Code da nota
        </button>
      </div>

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-xl bg-[var(--green-100)] px-4 py-3 text-[13px] font-semibold text-[var(--green-600)]">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="rounded-2xl bg-[var(--red-100)] p-4 text-[13.5px] font-medium text-[var(--red-500)]">
          {error}
        </div>
      )}

      {visibleJobs.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="mb-2 text-[12px] font-bold tracking-wide text-[var(--muted)] uppercase">
            Leituras em andamento
          </p>
          <ul className="flex flex-col gap-2">
            {visibleJobs.map((job) => (
              <li
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--page)] px-3 py-2.5 text-[12.5px]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--ink)]">
                    {job.status === 1
                      ? "Lendo a nota…"
                      : job.status === 3
                        ? "Não foi possível ler a nota"
                        : job.attempts
                          ? "Aguardando a SEFAZ liberar a nota"
                          : "Na fila de leitura"}
                  </p>
                  <p className="truncate text-[var(--muted)]">
                    Lida em {formatDateTime(job.created_at)}
                    {job.status === 0 && job.next_attempt_at
                      ? ` · nova tentativa às ${formatDateTime(job.next_attempt_at).slice(-5)}`
                      : ""}
                    {job.status === 3 && job.last_error
                      ? ` · ${job.last_error}`
                      : ""}
                  </p>
                </div>
                {job.status === 3 && (
                  <button
                    type="button"
                    onClick={() => void handleRetry(job)}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-bold text-[var(--blue-700)] ring-1 ring-[var(--blue-300)] hover:bg-[var(--blue-100)]"
                  >
                    <RefreshIcon className="h-3.5 w-3.5" />
                    Tentar de novo
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <MonthFilterBar
        dateFrom={dateFrom}
        dateTo={dateTo}
        onChange={(start, end) => {
          setPage(1);
          setDateFrom(start);
          setDateTo(end);
        }}
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || "all"}
              type="button"
              onClick={() => {
                setPage(1);
                setStatus(tab.value);
              }}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${
                status === tab.value
                  ? "bg-[var(--blue-500)] text-white"
                  : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
          <SearchIcon className="h-4 w-4 flex-none text-[var(--muted)]" />
          <input
            type="text"
            placeholder="Buscar por fornecedor, número ou chave"
            value={search}
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
            className="w-full bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 sm:p-3">
        {loading ? (
          <div className="flex flex-col gap-2 p-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-xl bg-[var(--page)]"
              />
            ))}
          </div>
        ) : notes.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-[var(--muted)]">
            {status === "pending"
              ? "Nenhuma nota esperando entrada."
              : "Nenhuma nota encontrada."}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {notes.map((note) => {
              const pending = pendingItems(note).length;
              const items = (note.products || []).length;
              return (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => setOpenNoteId(note.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-[var(--page)]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold text-[var(--ink)]">
                        {note.issuer?.name ||
                          note.description ||
                          "Nota de entrada"}
                      </p>
                      <p className="text-[12px] text-[var(--muted)]">
                        #{note.code} · {formatDate(note.created_at)} · {items}{" "}
                        {items === 1 ? "item" : "itens"}
                        {note.qr_code ? " · NFC-e" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {note.entered_at ? (
                        <span className="rounded-full bg-[var(--green-100)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--green-600)]">
                          Entrada feita
                        </span>
                      ) : pending > 0 ? (
                        <span className="rounded-full bg-[var(--amber-100)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--amber-500)]">
                          {pending} sem produto
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--blue-100)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--blue-700)]">
                          Pronta para entrada
                        </span>
                      )}
                      <span className="text-[14px] font-bold text-[var(--ink)]">
                        {formatCurrency(toNumber(note.total))}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {lastPage > 1 && (
          <div className="flex items-center justify-end gap-2 p-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
              className="rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="text-[12.5px] text-[var(--muted)]">
              {page} de {lastPage}
            </span>
            <button
              type="button"
              disabled={page >= lastPage}
              onClick={() => setPage((value) => value + 1)}
              className="rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] disabled:opacity-40"
            >
              Próxima
            </button>
          </div>
        )}
      </div>

      {scanOpen && (
        <ScanModal
          onClose={() => setScanOpen(false)}
          onSubmit={handleScanned}
        />
      )}
    </div>
  );
}

function ScanModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (url: string) => Promise<void>;
}) {
  const [link, setLink] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(value: string) {
    if (sending) return;
    if (!looksLikeNfceUrl(value)) {
      scanFeedback(false);
      setError(
        "Esse QR Code não é de uma nota fiscal (NFC-e). Aponte para o QR Code no rodapé do cupom.",
      );
      return;
    }
    scanFeedback(true);
    setSending(true);
    setError(null);
    try {
      await onSubmit(value);
    } catch (err) {
      setError(
        errorMessage(err, "Não foi possível enviar a nota para leitura."),
      );
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[95vh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-t-2xl bg-[var(--surface)] p-5 shadow-[var(--card-shadow)] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-bold text-[var(--ink)]">
              Ler QR Code da nota
            </h2>
            <p className="text-[12.5px] text-[var(--muted)]">
              Aponte a câmera para o QR Code no rodapé do cupom fiscal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--page)]"
            aria-label="Fechar"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <BarcodeScanner
          mode="qr"
          paused={sending}
          onScan={(code) => void submit(code)}
          className="aspect-square w-full"
        />

        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(link);
          }}
        >
          <label className="text-[12px] font-semibold text-[var(--ink-soft)]">
            Ou cole o link do QR Code
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://..."
              className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--page)] px-3 py-2.5 text-[13px] text-[var(--ink)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !link.trim()}
              className="rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13px] font-bold text-white disabled:opacity-50"
            >
              {sending ? "Enviando…" : "Enviar"}
            </button>
          </div>
        </form>

        {error && (
          <p className="rounded-xl bg-[var(--red-100)] px-3 py-2 text-[12.5px] font-medium text-[var(--red-500)]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
