import { useEffect, useState } from 'react'
import { fetchNfsesSummary, type NfseSummary } from '../lib/nfse'
import { formatCurrency } from '../lib/format'
import type { AuthSession, AuthCompany } from '../lib/auth'

export type NfsesSummaryFilter = 'authorized' | 'pending' | 'error' | 'cancelled' | 'total'

// Status da NFS-e que cada quadro mostra na lista.
export const NFSES_SUMMARY_STATUS: Record<NfsesSummaryFilter, string> = {
  authorized: '2',
  pending: '0,1',
  error: '3',
  cancelled: '4',
  total: '',
}

interface NfsesSummaryCardsProps {
  session: AuthSession
  company: AuthCompany
  search?: string
  dateStart?: string
  dateEnd?: string
  activeFilter: NfsesSummaryFilter | null
  onFilterChange: (filter: NfsesSummaryFilter | null) => void
  refreshKey?: number
}

export function NfsesSummaryCards({
  session,
  company,
  search,
  dateStart,
  dateEnd,
  activeFilter,
  onFilterChange,
  refreshKey,
}: NfsesSummaryCardsProps) {
  const [summary, setSummary] = useState<NfseSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchNfsesSummary(session.token.token, company.id, { search, dateStart, dateEnd })
      .then((res) => {
        if (!cancelled) setSummary(res)
      })
      .catch(() => {
        if (!cancelled) setSummary(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [session.token.token, company.id, search, dateStart, dateEnd, refreshKey])

  const cards: { key: NfsesSummaryFilter; label: string; barVar: string; textVar: string }[] = [
    { key: 'authorized', label: 'Emitidas', barVar: '--green-600', textVar: '--green-600' },
    { key: 'pending', label: 'Em aberto', barVar: '--blue-500', textVar: '--blue-700' },
    { key: 'error', label: 'Com erro', barVar: '--amber-500', textVar: '--amber-500' },
    { key: 'cancelled', label: 'Canceladas', barVar: '--red-500', textVar: '--red-500' },
    { key: 'total', label: 'Total', barVar: '--ink', textVar: '--ink' },
  ]

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
      <div className="grid grid-cols-2 divide-y divide-[var(--border)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        {cards.map((card) => {
          const isActive = activeFilter === card.key
          const dimmed = activeFilter !== null && !isActive
          const bucket = summary?.[card.key]
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onFilterChange(isActive ? null : card.key)}
              title={card.key === 'total' ? 'Todas as notas, menos as canceladas' : undefined}
              className={`relative py-2.5 text-center transition-all duration-300 hover:bg-[var(--page)] ${
                dimmed ? 'opacity-40' : ''
              } ${card.key === 'total' ? 'col-span-2 sm:col-span-1' : ''}`}
            >
              <span
                className="absolute left-0 right-0 top-0 transition-all duration-300"
                style={{ height: isActive ? 4 : 0, backgroundColor: `var(${card.barVar})` }}
              />
              <dt className="text-[11.5px] font-semibold text-[var(--muted)]">
                {card.label} ({loading ? '…' : bucket?.count ?? 0})
              </dt>
              <dd className="mt-0.5 text-[15.5px] font-bold tracking-tight" style={{ color: `var(${card.textVar})` }}>
                {loading ? '—' : formatCurrency(bucket?.total ?? 0)}
              </dd>
            </button>
          )
        })}
      </div>
    </div>
  )
}
