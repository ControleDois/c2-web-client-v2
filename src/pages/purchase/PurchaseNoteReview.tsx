import { useCallback, useEffect, useMemo, useState } from "react";
import {
  confirmPurchaseNote,
  createProductFromPurchaseNoteItem,
  deletePurchaseNote,
  deletePurchaseNoteItem,
  fetchPurchaseNote,
  linkPurchaseNoteItem,
  setPurchaseNoteItemConversion,
  setPurchaseNoteItemSaleValue,
  toNumber,
  type PurchaseNote,
  type PurchaseNoteItem,
} from "../../lib/purchaseNotes";
import {
  fetchProducts,
  PRODUCT_UNIT_OPTIONS,
  type ProductRecord,
} from "../../lib/products";
import { ApiError } from "../../lib/api";
import { formatCurrency, formatDate, formatDateTime } from "../../lib/format";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { SearchSelectField } from "../../components/form/SearchSelectField";
import {
  CheckCircleIcon,
  ChevronLeftIcon,
  PlusIcon,
  TrashIcon,
} from "../../components/icons";
import type { AuthCompany, AuthSession } from "../../lib/auth";

// Conferência da nota de entrada em tela cheia: cada item da nota é ligado a um produto do
// estoque e, quando a nota vem em caixa/fardo, diz quantas unidades vêm em cada uma.
// O sistema lembra o vínculo e a conversão para o próximo pedido do mesmo fornecedor.

interface PurchaseNoteReviewProps {
  session: AuthSession;
  company: AuthCompany;
  noteId: string;
  onBack: () => void;
  onChanged: () => void;
}

type ItemFilter = "all" | "pending" | "conversion";

const PACK_UNITS = [
  "CX",
  "CA",
  "FD",
  "FARDO",
  "PCT",
  "PC",
  "PAC",
  "DZ",
  "KIT",
  "DP",
  "EMB",
  "BD",
  "SC",
  "GF",
  "GR",
];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

// Fornecedor costuma numerar a unidade (UND9, CXA2, FDO1, PCT9): vale o nome sem o número.
function normalizeUnit(unit?: string | null) {
  const raw = String(unit || "")
    .trim()
    .toUpperCase();
  const value = raw.replace(/\d+$/, "") || raw;
  if (["UN", "UND", "UNID", "UNI", "U", "UNIDADE", "UNIDAD"].includes(value)) return "UN";
  if (["CX", "CXA", "CXT", "CAIXA"].includes(value)) return "CX";
  if (["FD", "FDO", "FARDO"].includes(value)) return "FD";
  if (["PCT", "PC", "PAC", "PACOTE"].includes(value)) return "PCT";
  if (["KG", "KGS", "QUILO"].includes(value)) return "KG";
  if (["LT", "L", "LITRO"].includes(value)) return "LT";
  return value;
}

function factorOf(item: PurchaseNoteItem) {
  const factor = toNumber(item.conversion_factor);
  return factor > 0 ? factor : 1;
}

function isPackUnit(unit?: string | null) {
  return PACK_UNITS.includes(normalizeUnit(unit));
}

// Tenta achar "quantas por caixa" na descrição do fornecedor: C/12, CX 24, 12X350ML, 6UN, dúzia.
function suggestFactor(item: PurchaseNoteItem): number | null {
  const unit = normalizeUnit(item.unit);
  if (unit === "DZ") return 12;
  const text = String(item.description || "").toUpperCase();
  const patterns = [
    /C\/\s*(\d{1,4})\b/,
    /\bCX\s*(?:C\/?)?\s*(\d{1,4})\b/,
    /\b(\d{1,4})\s*(?:UN|UND|UNID|UNIDADES)\b/,
    /\b(\d{1,3})\s*X\s*\d/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    const value = match ? Number(match[1]) : 0;
    if (value > 1 && value <= 1000) return value;
  }
  return null;
}

// Unidade avulsa (UN = UN) com fator igual à quantidade comprada: quase sempre a quantidade
// foi digitada no lugar de "quantas vêm em 1" (o estoque entraria ao quadrado).
function suspiciousFactor(item: PurchaseNoteItem) {
  if (!item.product_id) return false;
  const factor = factorOf(item);
  if (factor <= 1) return false;
  const noteUnit = normalizeUnit(item.unit);
  const stockUnit = normalizeUnit(item.product?.unit || item.unit);
  if (isPackUnit(noteUnit) || noteUnit !== stockUnit) return false;
  return true;
}

function needsConversion(item: PurchaseNoteItem) {
  if (!item.product_id) return false;
  if (factorOf(item) !== 1) return false;
  const noteUnit = normalizeUnit(item.unit);
  const stockUnit = normalizeUnit(item.product?.unit);
  if (isPackUnit(noteUnit)) return true;
  return Boolean(stockUnit) && Boolean(noteUnit) && stockUnit !== noteUnit;
}

function formatQuantity(value: number) {
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

export function PurchaseNoteReview({
  session,
  company,
  noteId,
  onBack,
  onChanged,
}: PurchaseNoteReviewProps) {
  const token = session.token.token;
  const [note, setNote] = useState<PurchaseNote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ItemFilter>("all");
  // Itens do filtro congelados na hora em que ele foi escolhido: vincular um item não o tira
  // da frente (ele fica na lista, marcado como pronto). Só muda ao trocar de filtro.
  const [pinnedIds, setPinnedIds] = useState<string[] | null>(null);
  const [creatingFor, setCreatingFor] = useState<{
    itemId: string;
    name: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmEntry, setConfirmEntry] = useState(false);

  const reload = useCallback(() => {
    return fetchPurchaseNote(token, noteId)
      .then(setNote)
      .catch((err) =>
        setError(errorMessage(err, "Não foi possível abrir a nota.")),
      );
  }, [token, noteId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const searchProducts = useCallback(
    (query: string) =>
      fetchProducts(token, company.id, { search: query, limit: 8 }).then(
        (res) => res.data,
      ),
    [token, company.id],
  );

  const items = useMemo(() => note?.products || [], [note]);
  const entered = Boolean(note?.entered_at);
  const pending = items.filter((item) => !item.product_id);
  const conversion = items.filter(needsConversion);
  const suspicious = items.filter(suspiciousFactor);
  const ready = items.length - pending.length;
  const visible =
    filter === "all"
      ? items
      : pinnedIds
        ? items.filter((item) => pinnedIds.includes(item.id))
        : filter === "pending"
          ? pending
          : conversion;

  function chooseFilter(next: ItemFilter) {
    setFilter(next);
    setPinnedIds(
      next === "pending"
        ? pending.map((item) => item.id)
        : next === "conversion"
          ? conversion.map((item) => item.id)
          : null,
    );
  }

  function replaceItem(updated: PurchaseNoteItem) {
    setNote((current) =>
      current
        ? {
            ...current,
            products: (current.products || []).map((item) =>
              item.id === updated.id ? { ...item, ...updated } : item,
            ),
          }
        : current,
    );
  }

  async function saveItem(
    itemId: string,
    action: () => Promise<PurchaseNoteItem>,
    fallback: string,
  ) {
    setSavingItemId(itemId);
    setError(null);
    try {
      replaceItem(await action());
      onChanged();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setSavingItemId(null);
    }
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await reload();
      onChanged();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  const tabs: { value: ItemFilter; label: string; count: number }[] = [
    { value: "all", label: "Todos", count: items.length },
    { value: "pending", label: "Sem produto", count: pending.length },
    {
      value: "conversion",
      label: "Conferir conversão",
      count: conversion.length,
    },
  ];

  return (
    <div className="flex min-h-full flex-col gap-5 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex w-fit items-center gap-1.5 text-[13px] font-semibold text-[var(--blue-700)] hover:underline"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          Notas de entrada
        </button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold tracking-wide text-[var(--blue-700)] uppercase">
              Conferência da nota
            </p>
            <h1 className="mt-0.5 truncate text-[22px] font-bold tracking-tight text-[var(--ink)]">
              {note?.issuer?.name ||
                note?.description ||
                (note ? "Nota de entrada" : "Carregando…")}
            </h1>
            {note && (
              <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                #{note.code} · {formatDate(note.created_at)}
                {note.issuer?.document ? ` · ${note.issuer.document}` : ""}
                {note.qr_code ? " · NFC-e" : ""}
              </p>
            )}
            {note?.document_key && (
              <p className="mt-0.5 text-[11px] break-all text-[var(--muted)]">
                Chave {note.document_key}
              </p>
            )}
          </div>
          {note && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-right">
              <p className="text-[11.5px] font-semibold text-[var(--muted)] uppercase">
                Total da nota
              </p>
              <p className="text-[20px] font-bold text-[var(--ink)]">
                {formatCurrency(toNumber(note.total))}
              </p>
            </div>
          )}
        </div>
      </div>

      {entered ? (
        <p className="flex items-center gap-2 rounded-xl bg-[var(--green-100)] px-4 py-3 text-[13px] font-semibold text-[var(--green-600)]">
          <CheckCircleIcon className="h-4 w-4" />
          Entrada no estoque feita em {formatDateTime(note?.entered_at)}.
          Mudanças aqui corrigem o estoque.
        </p>
      ) : (
        note && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13.5px] font-bold text-[var(--ink)]">
                {ready} de {items.length}{" "}
                {items.length === 1 ? "item pronto" : "itens prontos"}
              </p>
              <p className="text-[12.5px] text-[var(--ink-soft)]">
                {pending.length > 0
                  ? `Escolha o produto de ${pending.length} ${pending.length === 1 ? "item" : "itens"}.`
                  : conversion.length > 0
                    ? `Confira a conversão de ${conversion.length} ${conversion.length === 1 ? "item" : "itens"} em caixa/fardo.`
                    : "Tudo certo. Pode dar entrada no estoque."}
              </p>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--page)]">
              <div
                className="h-full rounded-full bg-[var(--green-600)] transition-all"
                style={{
                  width: `${items.length ? (ready / items.length) * 100 : 0}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[11.5px] text-[var(--muted)]">
              O vínculo e a conversão ficam guardados: na próxima nota desse
              fornecedor os mesmos itens já vêm prontos.
            </p>
          </div>
        )
      )}

      {error && (
        <p className="rounded-xl bg-[var(--red-100)] px-4 py-3 text-[13px] font-medium text-[var(--red-500)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-1 self-start rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => chooseFilter(tab.value)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${
              filter === tab.value
                ? "bg-[var(--blue-500)] text-white"
                : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
            }`}
          >
            {tab.label}
            <span
              className={`rounded-full px-1.5 text-[11px] font-bold ${
                filter === tab.value
                  ? "bg-white/25 text-white"
                  : "bg-[var(--page)] text-[var(--muted)]"
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {!note ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl bg-[var(--surface)]"
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-[13px] text-[var(--muted)]">
          {filter === "pending"
            ? "Todos os itens já têm produto."
            : filter === "conversion"
              ? "Nenhuma conversão para conferir."
              : "A nota não tem itens."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="hidden grid-cols-[minmax(0,1.25fr)_minmax(0,1.35fr)_minmax(0,1fr)_40px] gap-4 border-b border-[var(--border)] bg-[var(--page)] px-4 py-2.5 text-[11px] font-bold tracking-wide text-[var(--muted)] uppercase lg:grid">
            <span>Item na nota</span>
            <span>Produto no estoque</span>
            <span>Conversão, entrada e venda</span>
            <span />
          </div>
          <ul className="divide-y divide-[var(--border)]">
            {visible.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                index={items.indexOf(item) + 1}
                entered={entered}
                saving={savingItemId === item.id || busy}
                creating={
                  creatingFor?.itemId === item.id ? creatingFor.name : null
                }
                searchProducts={searchProducts}
                onLink={(product) =>
                  void saveItem(
                    item.id,
                    () =>
                      linkPurchaseNoteItem(token, noteId, item.id, product.id),
                    "Não foi possível vincular o produto.",
                  )
                }
                onUnlink={() =>
                  void saveItem(
                    item.id,
                    () => linkPurchaseNoteItem(token, noteId, item.id, null),
                    "Não foi possível desvincular.",
                  )
                }
                onFactor={(factor) =>
                  void saveItem(
                    item.id,
                    () =>
                      setPurchaseNoteItemConversion(
                        token,
                        noteId,
                        item.id,
                        factor,
                      ),
                    "Não foi possível salvar a conversão.",
                  )
                }
                onSaleValue={(value) =>
                  void saveItem(
                    item.id,
                    () => setPurchaseNoteItemSaleValue(token, noteId, item.id, value),
                    "Não foi possível salvar o preço de venda.",
                  )
                }
                onStartCreate={(typed) =>
                  setCreatingFor({
                    itemId: item.id,
                    name: typed || item.description || "",
                  })
                }
                onCancelCreate={() => setCreatingFor(null)}
                onCreate={async (data) => {
                  await createProductFromPurchaseNoteItem(
                    token,
                    noteId,
                    item.id,
                    data,
                  );
                  setCreatingFor(null);
                  await reload();
                  onChanged();
                }}
                onRemove={() =>
                  void run(
                    () => deletePurchaseNoteItem(token, noteId, item.id),
                    "Não foi possível remover o item.",
                  )
                }
              />
            ))}
          </ul>
        </div>
      )}

      {note && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-auto -mb-4 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_rgba(0,0,0,0.06)] sm:-mx-6 sm:-mb-6 lg:-mx-8 lg:-mb-8">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="mr-auto min-w-0">
              <p className="text-[13px] font-bold text-[var(--ink)]">
                {items.length} {items.length === 1 ? "item" : "itens"} ·{" "}
                {formatCurrency(toNumber(note.total))}
              </p>
              <p className="text-[12px] text-[var(--muted)]">
                {entered
                  ? "Entrada já feita."
                  : pending.length > 0
                    ? `Faltam ${pending.length} sem produto.`
                    : conversion.length > 0
                      ? `${conversion.length} em caixa/fardo sem conversão (entram 1 para 1).`
                      : "Pronta para entrada."}
              </p>
            </div>
            {!entered && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
                className="rounded-xl px-4 py-2.5 text-[13px] font-semibold text-[var(--red-500)] hover:bg-[var(--red-100)]"
              >
                Excluir nota
              </button>
            )}
            {!entered && (
              <button
                type="button"
                disabled={busy || pending.length > 0 || items.length === 0}
                onClick={() =>
                  conversion.length > 0 || suspicious.length > 0
                    ? setConfirmEntry(true)
                    : void run(
                        () => confirmPurchaseNote(token, noteId),
                        "Não foi possível dar entrada.",
                      )
                }
                className="rounded-xl bg-[var(--green-600)] px-5 py-2.5 text-[13.5px] font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                title={
                  pending.length > 0
                    ? "Escolha o produto de todos os itens antes"
                    : undefined
                }
              >
                Dar entrada no estoque
              </button>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmEntry}
        title={suspicious.length > 0 ? "Confira a conversão" : "Itens em caixa sem conversão"}
        message={[
          suspicious.length > 0
            ? `${suspicious.length === 1 ? "Este item é unidade e está" : "Estes itens são unidade e estão"} com conversão maior que 1 (a quantidade vai multiplicada no estoque): ${suspicious
                .map((item) => `${item.description} (1 ${item.unit} = ${formatQuantity(factorOf(item))})`)
                .join(", ")}.`
            : "",
          conversion.length > 0
            ? `${conversion.length} ${conversion.length === 1 ? "item está" : "itens estão"} em caixa/fardo com conversão 1 para 1 (1 caixa entra como 1 unidade).`
            : "",
          "Dar entrada assim mesmo?",
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel="Dar entrada"
        danger={false}
        loading={busy}
        onCancel={() => setConfirmEntry(false)}
        onConfirm={() =>
          void run(async () => {
            await confirmPurchaseNote(token, noteId);
            setConfirmEntry(false);
          }, "Não foi possível dar entrada.")
        }
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Excluir nota de entrada"
        message="A nota sai da lista e nada entra no estoque. Para trazê-la de volta, leia o QR Code de novo."
        confirmLabel="Excluir"
        danger
        loading={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() =>
          void run(async () => {
            await deletePurchaseNote(token, noteId);
            setConfirmDelete(false);
            onBack();
          }, "Não foi possível excluir a nota.")
        }
      />
    </div>
  );
}

interface ItemRowProps {
  item: PurchaseNoteItem;
  index: number;
  entered: boolean;
  saving: boolean;
  creating: string | null;
  searchProducts: (query: string) => Promise<ProductRecord[]>;
  onLink: (product: ProductRecord) => void;
  onUnlink: () => void;
  onFactor: (factor: number) => void;
  onSaleValue: (value: number) => void;
  onStartCreate: (typed: string) => void;
  onCancelCreate: () => void;
  onCreate: (data: {
    name: string;
    barcode?: string;
    unit?: string;
    sale_value?: number;
    conversion_factor?: number;
  }) => Promise<void>;
  onRemove: () => void;
}

function ItemRow({
  item,
  index,
  entered,
  saving,
  creating,
  searchProducts,
  onLink,
  onUnlink,
  onFactor,
  onSaleValue,
  onStartCreate,
  onCancelCreate,
  onCreate,
  onRemove,
}: ItemRowProps) {
  const factor = factorOf(item);
  const [factorText, setFactorText] = useState(
    String(factor).replace(".", ","),
  );
  useEffect(
    () => setFactorText(String(factorOf(item)).replace(".", ",")),
    [item],
  );

  const linked = Boolean(item.product_id);
  const noteUnit = (item.unit || "UN").toUpperCase();
  const stockUnit = (item.product?.unit || noteUnit).toUpperCase();
  const amount = toNumber(item.amount);
  const cost = toNumber(item.cost_value);
  const stockQuantity = amount * factor;
  const stockCost = factor > 0 ? cost / factor : cost;
  const suggestion = suggestFactor(item);
  const suspicious = suspiciousFactor(item);
  const warn = needsConversion(item) || suspicious;
  const saleValue = toNumber(item.product?.sale_value);
  const [saleText, setSaleText] = useState(saleValue ? saleValue.toFixed(2).replace(".", ",") : "");
  useEffect(() => {
    const value = toNumber(item.product?.sale_value);
    setSaleText(value ? value.toFixed(2).replace(".", ",") : "");
  }, [item.product?.sale_value]);
  const typedSale = Number(saleText.replace(/\./g, "").replace(",", ".")) || 0;
  const margin = typedSale > 0 && stockCost > 0 ? ((typedSale - stockCost) / typedSale) * 100 : null;

  function commitSale(text: string) {
    const value = Number(text.replace(/\./g, "").replace(",", "."));
    if (!text.trim() || !(value >= 0) || !Number.isFinite(value)) {
      setSaleText(saleValue ? saleValue.toFixed(2).replace(".", ",") : "");
      return;
    }
    if (Math.round(value * 100) !== Math.round(saleValue * 100)) onSaleValue(value);
  }

  function commitFactor(text: string) {
    const value = Number(text.replace(",", "."));
    if (!(value > 0)) {
      setFactorText(String(factor).replace(".", ","));
      return;
    }
    if (value !== factor) onFactor(value);
  }

  return (
    <li className={`px-4 py-4 ${warn ? "bg-[var(--amber-100)]/40" : ""}`}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.35fr)_minmax(0,1fr)_40px] lg:items-start">
        <div className="flex min-w-0 gap-3">
          <span
            className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full text-[11px] font-bold ${
              linked
                ? "bg-[var(--green-100)] text-[var(--green-600)]"
                : "bg-[var(--amber-100)] text-[var(--amber-500)]"
            }`}
          >
            {linked ? "✓" : index}
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-[var(--ink)]">
              {item.description || "Item"}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[var(--ink-soft)]">
              <strong>
                {formatQuantity(amount)} {noteUnit}
              </strong>{" "}
              × {formatCurrency(cost)} ={" "}
              {formatCurrency(toNumber(item.subtotal))}
            </p>
            {item.code_c && (
              <p className="text-[11.5px] text-[var(--muted)]">
                Código {item.code_c}
              </p>
            )}
          </div>
        </div>

        <div className="min-w-0">
          {creating !== null ? (
            <CreateProductInline
              item={item}
              initialName={creating}
              onCancel={onCancelCreate}
              onSubmit={onCreate}
            />
          ) : (
            <SearchSelectField
              label="Produto no estoque"
              variant="page"
              placeholder="Buscar por nome ou código de barras"
              selectedLabel={item.product?.name ?? null}
              selectedSubLabel={
                item.product
                  ? `Estoque em ${stockUnit}${item.product.barcode ? ` · ${item.product.barcode}` : ""}`
                  : null
              }
              onSearch={searchProducts}
              getOptionLabel={(product: ProductRecord) => product.name}
              getOptionSubLabel={(product: ProductRecord) =>
                [
                  product.unit,
                  product.barcode || (product.code ? `#${product.code}` : ""),
                ]
                  .filter(Boolean)
                  .join(" · ") || undefined
              }
              onSelect={onLink}
              onClear={onUnlink}
              onCreate={(typed) => onStartCreate(typed)}
              createLabel="Cadastrar novo produto"
            />
          )}
          {!linked && creating === null && (
            <button
              type="button"
              onClick={() => onStartCreate(item.description || "")}
              className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold text-[var(--blue-700)] hover:underline"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Não existe? Cadastrar com os dados da nota
            </button>
          )}
        </div>

        <div className="min-w-0">
          <p className="mb-1 text-[11px] font-bold tracking-wide text-[var(--muted)] uppercase lg:hidden">
            Conversão e entrada
          </p>
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold whitespace-nowrap text-[var(--ink-soft)]">
              1 {noteUnit} =
            </span>
            <input
              value={factorText}
              disabled={saving || !linked}
              onChange={(event) =>
                setFactorText(event.target.value.replace(/[^\d.,]/g, ""))
              }
              onBlur={(event) => commitFactor(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter")
                  (event.target as HTMLInputElement).blur();
              }}
              inputMode="decimal"
              className={`w-20 rounded-lg border px-2.5 py-1.5 text-right text-[13.5px] font-bold text-[var(--ink)] focus:outline-none disabled:opacity-50 ${
                warn
                  ? "border-[var(--amber-500)] bg-[var(--surface)]"
                  : "border-[var(--border)] bg-[var(--page)]"
              }`}
              aria-label={`Quantas ${stockUnit} vêm em 1 ${noteUnit}`}
            />
            <span className="text-[13px] font-semibold text-[var(--ink-soft)]">
              {stockUnit}
            </span>
          </div>
          {linked ? (
            <p className="mt-1.5 text-[12.5px] text-[var(--ink)]">
              Entra{" "}
              <strong>
                {formatQuantity(stockQuantity)} {stockUnit}
              </strong>
              <span className="text-[var(--muted)]">
                {" "}
                · custo {formatCurrency(stockCost)}/{stockUnit}
              </span>
            </p>
          ) : null}
          {linked && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-semibold whitespace-nowrap text-[var(--ink-soft)]">
                Venda R$
              </span>
              <input
                value={saleText}
                disabled={saving}
                onChange={(event) => setSaleText(event.target.value.replace(/[^\d.,]/g, ""))}
                onBlur={(event) => commitSale(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                }}
                inputMode="decimal"
                placeholder="0,00"
                className={`w-24 rounded-lg border px-2.5 py-1.5 text-right text-[13.5px] font-bold text-[var(--ink)] focus:outline-none disabled:opacity-50 ${
                  !saleValue ? "border-[var(--amber-500)] bg-[var(--surface)]" : "border-[var(--border)] bg-[var(--page)]"
                }`}
                aria-label={`Preço de venda por ${stockUnit}`}
              />
              <span className="text-[12.5px] text-[var(--ink-soft)]">/{stockUnit}</span>
              {margin !== null && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11.5px] font-bold ${
                    margin < 0
                      ? "bg-[var(--red-100)] text-[var(--red-500)]"
                      : margin < 15
                        ? "bg-[var(--amber-100)] text-[var(--amber-500)]"
                        : "bg-[var(--green-100)] text-[var(--green-600)]"
                  }`}
                  title="Margem sobre o preço de venda"
                >
                  {margin < 0 ? "prejuízo " : "margem "}
                  {Math.abs(margin).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                </span>
              )}
              {!saleValue && <span className="text-[11.5px] font-semibold text-[var(--amber-500)]">sem preço</span>}
            </div>
          )}
          {!linked && (
            <p className="mt-1.5 text-[12px] text-[var(--muted)]">
              Escolha o produto primeiro.
            </p>
          )}
          {linked && entered && (
            <p className="mt-1.5 text-[11.5px] text-[var(--muted)]">
              Pode mudar a conversão a qualquer hora: o estoque desta nota é recalculado.
            </p>
          )}
          {linked && suggestion && suggestion !== factor && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onFactor(suggestion)}
              className="mt-1.5 rounded-lg bg-[var(--blue-100)] px-2.5 py-1 text-[12px] font-semibold text-[var(--blue-700)] hover:opacity-90"
            >
              Usar {suggestion} por {noteUnit.toLowerCase()} (lido na descrição)
            </button>
          )}
          {suspicious && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <p className="text-[12px] font-semibold text-[var(--amber-500)]">
                {noteUnit} já é unidade: 1 {noteUnit} = 1 {stockUnit}. A quantidade comprada (
                {formatQuantity(amount)}) já está na nota.
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={() => onFactor(1)}
                className="rounded-lg bg-[var(--blue-100)] px-2.5 py-1 text-[12px] font-semibold text-[var(--blue-700)] hover:opacity-90"
              >
                Corrigir para 1
              </button>
            </div>
          )}
          {warn && !suspicious && !suggestion && (
            <p className="mt-1.5 text-[12px] font-semibold text-[var(--amber-500)]">
              Vem em {noteUnit}: quantas {stockUnit} tem em cada?
            </p>
          )}
        </div>

        <div className="flex justify-end">
          {!entered && (
            <button
              type="button"
              disabled={saving}
              onClick={onRemove}
              className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--red-100)] hover:text-[var(--red-500)]"
              aria-label="Remover item"
              title="Remover item (não entra no estoque)"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function CreateProductInline({
  item,
  initialName,
  onCancel,
  onSubmit,
}: {
  item: PurchaseNoteItem;
  initialName: string;
  onCancel: () => void;
  onSubmit: (data: {
    name: string;
    barcode?: string;
    unit?: string;
    sale_value?: number;
    conversion_factor?: number;
  }) => Promise<void>;
}) {
  const noteUnit = (item.unit || "UN").toUpperCase();
  const suggestion = suggestFactor(item);
  const [name, setName] = useState(initialName || item.description || "");
  const [barcode, setBarcode] = useState(item.code_c || "");
  const [unit, setUnit] = useState(isPackUnit(noteUnit) ? "UN" : normalizeUnit(noteUnit) || "UN");
  const [factor, setFactor] = useState(
    String(isPackUnit(noteUnit) ? suggestion || 1 : 1),
  );
  const [saleValue, setSaleValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unitOptions = PRODUCT_UNIT_OPTIONS.some(
    (option) => option.value === unit,
  )
    ? PRODUCT_UNIT_OPTIONS
    : [{ value: unit, label: unit }, ...PRODUCT_UNIT_OPTIONS];
  const factorNumber = Number(factor.replace(",", ".")) || 1;
  const unitCost = toNumber(item.cost_value) / factorNumber;

  async function submit() {
    if (!name.trim()) {
      setError("Informe o nome do produto.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        barcode: barcode.trim() || undefined,
        unit,
        sale_value: Number(saleValue.replace(",", ".")) || undefined,
        conversion_factor: factorNumber,
      });
    } catch (err) {
      setError(errorMessage(err, "Não foi possível cadastrar o produto."));
      setSaving(false);
    }
  }

  const fieldClass =
    "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-[13px] text-[var(--ink)] focus:outline-none";

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--blue-300)] bg-[var(--blue-100)]/40 p-3">
      <p className="text-[12.5px] font-bold text-[var(--blue-700)]">
        Novo produto
      </p>
      <label className="flex flex-col gap-1 text-[11.5px] font-semibold text-[var(--ink-soft)]">
        Nome
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={fieldClass}
          autoFocus
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-[11.5px] font-semibold text-[var(--ink-soft)]">
          Código de barras
          <input
            value={barcode}
            onChange={(event) => setBarcode(event.target.value)}
            className={fieldClass}
            inputMode="numeric"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11.5px] font-semibold text-[var(--ink-soft)]">
          Unidade no estoque
          <select
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
            className={fieldClass}
          >
            {unitOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11.5px] font-semibold text-[var(--ink-soft)]">
          1 {noteUnit} = quantas {unit}? (não é a quantidade comprada)
          <input
            value={factor}
            onChange={(event) =>
              setFactor(event.target.value.replace(/[^\d.,]/g, ""))
            }
            className={fieldClass}
            inputMode="decimal"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11.5px] font-semibold text-[var(--ink-soft)]">
          Preço de venda ({unit})
          <input
            value={saleValue}
            onChange={(event) => setSaleValue(event.target.value)}
            className={fieldClass}
            inputMode="decimal"
            placeholder="0,00"
          />
        </label>
      </div>
      <p className="text-[11.5px] text-[var(--muted)]">
        Custo: {formatCurrency(unitCost)} por {unit}. Os dados fiscais você
        completa depois no cadastro do produto.
      </p>
      {error && (
        <p className="rounded-lg bg-[var(--red-100)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--red-500)]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-3 py-2 text-[12.5px] font-semibold text-[var(--ink-soft)]"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void submit()}
          className="rounded-lg bg-[var(--blue-500)] px-3.5 py-2 text-[12.5px] font-bold text-white disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Cadastrar e vincular"}
        </button>
      </div>
    </div>
  );
}
