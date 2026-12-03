import { useEffect, useState } from 'react'
import { apiGet, ApiError } from '../lib/api'
import { formatCurrency, formatDateTime } from '../lib/format'

export interface FoodCancellation {
  id: string
  kind: 'item' | 'table'
  moment: string
  description: string
  quantity: number
  total: number
  reason: string | null
  author_name: string | null
  requested_by_client: boolean
  table_number: number
  table_kind: string
  customer_name: string | null
  items?: { name: string; quantity: number; total: number }[]
}

export interface FoodCancellationsResponse {
  entries: FoodCancellation[]
  totals: { items_count: number; items_total: number; tables_count: number; tables_total: number }
}

function isoDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

// Sem período escolhido na tela: mês atual.
export function foodCancellationsRange(start?: string, end?: string) {
  const now = new Date()
  return {
    start: start || isoDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    end: end || start || isoDate(now),
  }
}

export function fetchFoodCancellations(token: string, companyId: string, start?: string, end?: string) {
  const range = foodCancellationsRange(start, end)
  return apiGet<FoodCancellationsResponse>('/food/cancellations', { companyId, ...range }, token)
}

interface Props {
  token: string
  companyId: string
  // Período da tela de vendas (mês ou De/até); vazio = mês atual.
  start?: string
  end?: string
}

// Itens excluídos das mesas e mesas canceladas no PDV/garçom, com motivo e quem cancelou.
export function CancellationsPanel({ token, companyId, start, end }: Props) {
  const [data, setData] = useState<FoodCancellationsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchFoodCancellations(token, companyId, start, end)
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Não foi possível carregar os cancelamentos.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token, companyId, start, end])

  const place = (entry: FoodCancellation) =>
    `${entry.table_kind === 'delivery' ? 'Delivery' : 'Mesa'} ${entry.table_number}${entry.customer_name ? ` · ${entry.customer_name}` : ''}`

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-[var(--ink)]">Mesas e itens cancelados no PDV</h2>
          <p className="text-[12.5px] text-[var(--muted)]">Itens excluídos das mesas e mesas canceladas, com o motivo e quem cancelou.</p>
        </div>
        {data && (
          <p className="text-[12.5px] font-semibold text-[var(--red-500)]">
            {data.totals.items_count} itens · {formatCurrency(data.totals.items_total)} &nbsp;|&nbsp; {data.totals.tables_count} mesas ·{' '}
            {formatCurrency(data.totals.tables_total)}
          </p>
        )}
      </div>

      {error && <p className="rounded-xl bg-[var(--red-100)] px-4 py-3 text-[12.5px] font-medium text-[var(--red-500)]">{error}</p>}

      {loading && !data ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-14 animate-pulse rounded-xl bg-[var(--page)]" />
          ))}
        </div>
      ) : data && data.entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-8 text-center text-[13px] text-[var(--muted)]">
          Nenhuma mesa ou item cancelado no período.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data?.entries.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-l-4 border-[var(--border)] border-l-[var(--red-500)] px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[var(--ink)]">
                    <span className="mr-2 rounded-full bg-[var(--red-500)] px-2 py-0.5 text-[10.5px] text-white">
                      {entry.kind === 'table' ? 'MESA CANCELADA' : 'ITEM EXCLUÍDO'}
                    </span>
                    {entry.kind === 'item' ? `${entry.quantity}x ${entry.description}` : place(entry)}
                  </p>
                  <p className="mt-1 text-[12px] text-[var(--ink-soft)]">
                    {entry.kind === 'item' ? `${place(entry)} · ` : ''}
                    {formatDateTime(entry.moment)}
                    {entry.author_name ? ` · por ${entry.author_name}` : ''}
                  </p>
                  <p className="mt-0.5 text-[12px] font-semibold text-[var(--red-500)]">
                    Motivo: {entry.reason || '—'}
                    {entry.requested_by_client ? ' · a pedido do cliente' : ''}
                  </p>
                  {entry.kind === 'table' && entry.items && entry.items.length > 0 && (
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">{entry.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}</p>
                  )}
                </div>
                <p className="flex-none text-[13.5px] font-bold text-[var(--red-500)]">{formatCurrency(entry.total)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
