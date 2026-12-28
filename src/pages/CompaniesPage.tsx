import { useEffect, useState } from 'react'
import {
  fetchCompanies,
  fetchCompaniesSummary,
  companySituation,
  COMPANY_SITUATION_LABELS,
  type CompanyRecord,
  type CompaniesSummary,
  type CompanySituation,
} from '../lib/companies'
import { formatDocument } from '../lib/formatDocument'
import { formatCurrency, formatDate } from '../lib/format'
import { ApiError } from '../lib/api'
import { getCached, setCached } from '../lib/cache'
import { SearchIcon, PlusIcon, PencilIcon, ChevronLeftIcon, ArrowUpRightIcon } from '../components/icons'
import type { AuthSession, AuthCompany } from '../lib/auth'

interface CompaniesPageProps {
  session: AuthSession
  company?: AuthCompany | null
  onBack: () => void
  onCreate: () => void
  onEdit: (company: CompanyRecord) => void
  onEnter: (company: CompanyRecord) => Promise<void>
}

const PAGE_SIZE = 20

const CARDS: { key: CompanySituation | 'total'; label: string; barVar: string; textVar: string }[] = [
  { key: 'active', label: 'Ativas', barVar: '--green-600', textVar: '--green-600' },
  { key: 'trial', label: 'Teste grátis', barVar: '--blue-500', textVar: '--blue-700' },
  { key: 'blocked', label: 'Bloqueadas', barVar: '--amber-500', textVar: '--amber-500' },
  { key: 'cancelled', label: 'Canceladas', barVar: '--red-500', textVar: '--red-500' },
  { key: 'total', label: 'Total', barVar: '--ink', textVar: '--ink' },
]

function situationTone(situation: CompanySituation): string {
  if (situation === 'active') return 'bg-[var(--green-100)] text-[var(--green-600)]'
  if (situation === 'trial') return 'bg-[var(--blue-100)] text-[var(--blue-700)]'
  if (situation === 'blocked') return 'bg-[var(--amber-100)] text-[var(--amber-500)]'
  return 'bg-[var(--red-100)] text-[var(--red-500)]'
}

function monthlyFee(item: CompanyRecord): number {
  return Number(item.company?.monthly_fee ?? 0)
}

function isExpired(item: CompanyRecord): boolean {
  const expires = item.company?.license_expires_at
  return Boolean(expires && new Date(expires) < new Date())
}

export function CompaniesPage({ session, company, onBack, onCreate, onEdit, onEnter }: CompaniesPageProps) {
  // Na matriz o Master enxerga todas as empresas do sistema; nas outras, só as vinculadas ao usuário.
  const isMatrix = Boolean(company?.is_master)
  const scopeOptions = isMatrix && company ? { scope: 'all' as const, companyId: company.id } : {}

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [situation, setSituation] = useState<CompanySituation | null>(null)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<CompanyRecord[]>([])
  const [meta, setMeta] = useState({ total: 0, lastPage: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [enteringId, setEnteringId] = useState<string | null>(null)
  const [summary, setSummary] = useState<CompaniesSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(true)

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    let cancelled = false
    const cacheKey = `companies:${session.user.id}:${company?.id ?? ''}:${isMatrix}:${page}:${debouncedSearch}:${situation ?? ''}`
    const cached = getCached<{ items: CompanyRecord[]; meta: typeof meta }>(cacheKey)

    if (cached) {
      setItems(cached.items)
      setMeta(cached.meta)
      setLoading(false)
    } else {
      setLoading(true)
    }
    setError(null)

    fetchCompanies(session.token.token, {
      search: debouncedSearch || undefined,
      page,
      limit: PAGE_SIZE,
      situation: situation ?? undefined,
      ...scopeOptions,
    })
      .then((res) => {
        if (cancelled) return
        const nextItems = res.data || []
        const nextMeta = { total: res.meta?.total ?? nextItems.length, lastPage: res.meta?.last_page ?? 1 }
        setItems(nextItems)
        setMeta(nextMeta)
        setCached(cacheKey, { items: nextItems, meta: nextMeta })
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError ? err.message : 'Não foi possível carregar as empresas.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, page, situation, isMatrix, company?.id, session.user.id, session.token.token])

  useEffect(() => {
    let cancelled = false
    setSummaryLoading(true)
    fetchCompaniesSummary(session.token.token, { search: debouncedSearch || undefined, ...scopeOptions })
      .then((res) => {
        if (!cancelled) setSummary(res)
      })
      .catch(() => {
        if (!cancelled) setSummary(null)
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, isMatrix, company?.id, session.token.token])

  async function handleEnter(item: CompanyRecord) {
    if (enteringId) return
    setEnteringId(item.id)
    setError(null)
    try {
      await onEnter(item)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível entrar na empresa.')
    } finally {
      setEnteringId(null)
    }
  }

  function handleCard(key: CompanySituation | 'total') {
    setPage(1)
    setSituation((current) => (key === 'total' || current === key ? null : key))
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="mb-3 flex items-center gap-1 text-[12.5px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <ChevronLeftIcon className="h-3.5 w-3.5" />
          Voltar
        </button>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold tracking-wide text-[var(--blue-700)] uppercase">Conta</p>
            <h1 className="mt-0.5 text-[22px] font-bold tracking-tight text-[var(--ink)]">Empresas</h1>
            {isMatrix && (
              <p className="mt-0.5 text-[12px] text-[var(--muted)]">Todas as empresas do sistema (visão da matriz).</p>
            )}
          </div>
          <button
            type="button"
            onClick={onCreate}
            className="flex items-center gap-2 rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[var(--blue-700)]"
          >
            <PlusIcon className="h-4 w-4" />
            Nova empresa
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
        <div className="grid grid-cols-2 divide-y divide-[var(--border)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          {CARDS.map((card) => {
            const isActive = card.key === 'total' ? situation === null : situation === card.key
            const dimmed = situation !== null && !isActive
            const data = summary?.[card.key]
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => handleCard(card.key)}
                title={card.key === 'total' ? 'Mensalidade somada sem as canceladas' : undefined}
                className={`relative py-2.5 text-center transition-all duration-300 hover:bg-[var(--page)] ${
                  dimmed ? 'opacity-40' : ''
                } ${card.key === 'total' ? 'col-span-2 sm:col-span-1' : ''}`}
              >
                <span
                  className="absolute left-0 right-0 top-0 transition-all duration-300"
                  style={{ height: isActive && situation !== null ? 4 : 0, backgroundColor: `var(${card.barVar})` }}
                />
                <dt className="text-[11.5px] font-semibold text-[var(--muted)]">{card.label}</dt>
                <dd className="mt-0.5 text-[19px] font-bold tracking-tight" style={{ color: `var(${card.textVar})` }}>
                  {summaryLoading ? '…' : data?.count ?? 0}
                </dd>
                {isMatrix && card.key !== 'cancelled' && card.key !== 'trial' && (
                  <p className="text-[11px] font-semibold text-[var(--muted)]">
                    {summaryLoading ? '—' : `${formatCurrency(data?.monthly_fee ?? 0)}/mês`}
                  </p>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex min-w-[240px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
        <SearchIcon className="h-4 w-4 flex-none text-[var(--muted)]" />
        <input
          type="text"
          placeholder="Buscar por nome, razão social, código ou CNPJ/CPF"
          value={search}
          onChange={(event) => {
            setPage(1)
            setSearch(event.target.value)
          }}
          className="w-full bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
        />
      </div>

      {error && (
        <div className="rounded-2xl bg-[var(--red-100)] p-4 text-[13.5px] font-medium text-[var(--red-500)]">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        {loading ? (
          <div className="flex flex-col gap-2.5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-11 animate-pulse rounded-xl bg-[var(--page)]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-[13.5px] text-[var(--muted)]">
            Nenhuma empresa encontrada{search ? ` para "${search}"` : ''}
            {situation ? ` em "${COMPANY_SITUATION_LABELS[situation]}"` : ''}.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2.5 sm:hidden">
              {items.map((item) => {
                const itemSituation = companySituation(item.company)
                return (
                  <div key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-[13.5px] font-bold text-[var(--ink)]">{item.name}</p>
                      <span
                        className={`flex-none rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${situationTone(itemSituation)}`}
                      >
                        {COMPANY_SITUATION_LABELS[itemSituation]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">{item.social_name || '—'}</p>
                    <p className="text-[12px] text-[var(--ink-soft)]">
                      {item.document ? formatDocument(item.document) : '—'}
                    </p>
                    {isMatrix && (
                      <p className="mt-0.5 text-[12px] text-[var(--ink-soft)]">
                        {monthlyFee(item) > 0 ? `${formatCurrency(monthlyFee(item))}/mês` : 'Sem mensalidade'}
                        {item.company?.license_expires_at && (
                          <span className={isExpired(item) ? 'text-[var(--red-500)]' : ''}>
                            {' · vence '}
                            {formatDate(item.company.license_expires_at)}
                          </span>
                        )}
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleEnter(item)}
                        disabled={enteringId !== null}
                        className="flex items-center gap-1.5 rounded-lg bg-[var(--blue-100)] px-3 py-1.5 text-[12px] font-semibold text-[var(--blue-700)] disabled:opacity-50"
                      >
                        <ArrowUpRightIcon className="h-3.5 w-3.5" />
                        {enteringId === item.id ? 'Entrando…' : 'Entrar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="flex items-center gap-1.5 rounded-lg bg-[var(--page)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink-soft)]"
                      >
                        <PencilIcon className="h-3.5 w-3.5" />
                        Editar
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold tracking-wide text-[var(--muted)] uppercase">
                    <th className="pb-2.5 pl-3">Nome</th>
                    <th className="pb-2.5">Documento</th>
                    <th className="pb-2.5">Situação</th>
                    {isMatrix && <th className="pb-2.5">Vencimento</th>}
                    {isMatrix && <th className="pb-2.5 text-right">Mensalidade</th>}
                    <th className="pb-2.5 pr-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const itemSituation = companySituation(item.company)
                    return (
                      <tr
                        key={item.id}
                        className={`border-b border-[var(--border)] transition-colors last:border-none hover:bg-[var(--blue-100)] ${
                          index % 2 === 1 ? 'bg-[var(--page)]' : ''
                        }`}
                      >
                        <td className="py-2.5 pl-3">
                          <p className="font-medium text-[var(--ink)]">{item.name}</p>
                          {item.social_name && item.social_name !== item.name && (
                            <p className="text-[11.5px] text-[var(--muted)]">{item.social_name}</p>
                          )}
                        </td>
                        <td className="py-2.5 font-mono whitespace-nowrap text-[var(--ink-soft)]">
                          {item.document ? formatDocument(item.document) : '—'}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase ${situationTone(itemSituation)}`}
                          >
                            {COMPANY_SITUATION_LABELS[itemSituation]}
                          </span>
                        </td>
                        {isMatrix && (
                          <td
                            className={`py-2.5 whitespace-nowrap ${
                              isExpired(item) && itemSituation !== 'cancelled' ? 'font-semibold text-[var(--red-500)]' : 'text-[var(--ink-soft)]'
                            }`}
                          >
                            {item.company?.license_expires_at ? formatDate(item.company.license_expires_at) : '—'}
                          </td>
                        )}
                        {isMatrix && (
                          <td className="py-2.5 text-right font-mono text-[var(--ink-soft)]">
                            {monthlyFee(item) > 0 ? formatCurrency(monthlyFee(item)) : '—'}
                          </td>
                        )}
                        <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void handleEnter(item)}
                            disabled={enteringId !== null}
                            className="mr-1.5 inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--blue-100)] px-2.5 text-[12px] font-semibold text-[var(--blue-700)] disabled:opacity-50"
                          >
                            <ArrowUpRightIcon className="h-3.5 w-3.5" />
                            {enteringId === item.id ? 'Entrando…' : 'Entrar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]"
                            aria-label="Editar"
                          >
                            <PencilIcon className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && items.length > 0 && (
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[12px] text-[var(--muted)]">
              {meta.total} empresa{meta.total === 1 ? '' : 's'}
            </p>
            {meta.lastPage > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] disabled:opacity-40"
                >
                  Anterior
                </button>
                <span className="text-[12.5px] text-[var(--ink-soft)]">
                  {page} / {meta.lastPage}
                </span>
                <button
                  type="button"
                  disabled={page >= meta.lastPage}
                  onClick={() => setPage((p) => Math.min(meta.lastPage, p + 1))}
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] disabled:opacity-40"
                >
                  Próxima
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
