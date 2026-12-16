import { useEffect, useState } from 'react'
import {
  fetchNfses,
  deleteNfse,
  sendNfse,
  forceSendNfse,
  fetchNfseLogs,
  fetchNfseFileUrl,
  fetchNfseXmlText,
  downloadNfseFile,
  cancelNfse,
  NFSE_CANCEL_REASONS,
  NFSE_STATUS_LABELS,
  type NfseRecord,
  type NfseSendLogRecord,
} from '../lib/nfse'
import { formatNfeProviderError, formatNfeMensagemSefaz } from '../lib/nfes'
import { useNfseStatusUpdates } from '../hooks/useNfseStatusUpdates'
import { ApiError } from '../lib/api'
import { extractPendencies, type Pendencies } from '../lib/pendencies'
import { PendenciesDialog } from '../components/PendenciesDialog'
import { formatCurrency, formatDateTime } from '../lib/format'
import {
  SearchIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  RefreshIcon,
  FileTextIcon,
  CloseIcon,
  AlertTriangleIcon,
  XCircleIcon,
  CopyIcon,
  EyeIcon,
  DownloadIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '../components/icons'
import { NfsesSummaryCards, NFSES_SUMMARY_STATUS, type NfsesSummaryFilter } from '../components/NfsesSummaryCards'
import { DocumentViewerModal } from '../components/DocumentViewerModal'
import { NfeXmlViewerModal } from '../components/NfeXmlViewerModal'
import { Select } from '../components/form/Select'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { RowActionsMenu, type RowAction } from '../components/RowActionsMenu'
import type { AuthSession, AuthCompany } from '../lib/auth'

interface NfsesPageProps {
  session: AuthSession
  company: AuthCompany
  onCreate: () => void
  onEdit: (nfse: NfseRecord) => void
}

type PeriodKey = 'all' | 'today' | '7d' | 'month'

const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'today', label: 'Hoje' },
  { key: '7d', label: '7 dias' },
  { key: 'month', label: 'Este mês' },
]

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// AAAA-MM-DD no horário local (o toISOString puxaria para o dia seguinte à noite).
function toLocalISODate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function monthRange(year: number, month: number): { start: string; end: string } {
  return { start: toLocalISODate(new Date(year, month, 1)), end: toLocalISODate(new Date(year, month + 1, 0)) }
}

function getPeriodRange(key: PeriodKey): { start?: string; end?: string } {
  const now = new Date()
  if (key === 'today') {
    const today = toLocalISODate(now)
    return { start: today, end: today }
  }
  if (key === '7d') {
    const start = new Date(now)
    start.setDate(start.getDate() - 6)
    return { start: toLocalISODate(start), end: toLocalISODate(now) }
  }
  if (key === 'month') return monthRange(now.getFullYear(), now.getMonth())
  return {}
}

function statusTone(status: number): string {
  if (status === 2) return 'bg-[var(--green-100)] text-[var(--green-600)]'
  if (status === 3) return 'bg-[var(--red-100)] text-[var(--red-500)]'
  if (status === 4) return 'bg-[var(--page)] text-[var(--muted)]'
  if (status === 1) return 'bg-[var(--blue-100)] text-[var(--blue-700)]'
  return 'bg-[var(--amber-100)] text-[var(--amber-500)]'
}

export function NfsesPage({ session, company, onCreate, onEdit }: NfsesPageProps) {
  const token = session.token.token
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [period, setPeriod] = useState<PeriodKey>('month')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [monthsYear, setMonthsYear] = useState(() => new Date().getFullYear())
  const [summaryFilter, setSummaryFilter] = useState<NfsesSummaryFilter | null>(null)
  const [summaryRefreshKey, setSummaryRefreshKey] = useState(0)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<NfseRecord[]>([])
  const [meta, setMeta] = useState({ total: 0, lastPage: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [busyId, setBusyId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<NfseRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendencies, setPendencies] = useState<Pendencies | null>(null)
  const [logsTarget, setLogsTarget] = useState<NfseRecord | null>(null)
  const [logs, setLogs] = useState<NfseSendLogRecord[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [errorTarget, setErrorTarget] = useState<NfseRecord | null>(null)
  const [danfseView, setDanfseView] = useState<{ nfse: NfseRecord; url: string } | null>(null)
  const [xmlView, setXmlView] = useState<{ nfse: NfseRecord; xml: string } | null>(null)
  const [cancelTarget, setCancelTarget] = useState<NfseRecord | null>(null)
  const [cancelReasonCode, setCancelReasonCode] = useState(1)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  // Um período De/Até tem prioridade sobre os atalhos (Tudo/Hoje/7 dias/Este mês).
  const dateRange = dateFrom || dateTo ? { start: dateFrom || undefined, end: dateTo || undefined } : getPeriodRange(period)

  function changePage1<T>(setter: (value: T) => void) {
    return (value: T) => {
      setPage(1)
      setter(value)
    }
  }

  function handleSummaryFilterChange(filter: NfsesSummaryFilter | null) {
    setPage(1)
    setSummaryFilter(filter)
    setStatus(filter ? NFSES_SUMMARY_STATUS[filter] : '')
  }

  function reload() {
    reload()
    setSummaryRefreshKey((key) => key + 1)
  }

  function load() {
    setLoading(true)
    setError(null)
    fetchNfses(token, company.id, {
      search: search || undefined,
      status: status === '' ? undefined : status,
      dateStart: dateRange.start,
      dateEnd: dateRange.end,
      page,
      limit: 20,
    })
      .then((res) => {
        setItems(res.data)
        setMeta({ total: res.meta?.total ?? res.data.length, lastPage: res.meta?.last_page ?? 1 })
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Não foi possível carregar as NFS-e.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [token, company.id, search, status, page, dateRange.start, dateRange.end])

  useNfseStatusUpdates(company.id, (updated) => {
    setItems((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...(updated as Partial<NfseRecord>) } : item)))
    setErrorTarget((prev) => (prev && prev.id === updated.id ? { ...prev, ...(updated as Partial<NfseRecord>) } : prev))
    setSummaryRefreshKey((key) => key + 1)
  })

  // Lista de pendências do cadastro abre um quadro organizado; erro simples segue no aviso.
  function showActionError(err: unknown, fallback: string) {
    const found = extractPendencies(err)
    if (found) setPendencies(found)
    else setActionError(formatNfeProviderError(err, fallback))
  }

  async function handleSend(nfse: NfseRecord) {
    setBusyId(nfse.id)
    setActionError(null)
    try {
      await sendNfse(token, nfse.id)
      reload()
    } catch (err) {
      showActionError(err, 'Não foi possível enviar a NFS-e.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleForceSend(nfse: NfseRecord) {
    setBusyId(nfse.id)
    setActionError(null)
    try {
      await forceSendNfse(token, nfse.id)
      reload()
    } catch (err) {
      showActionError(err, 'Não foi possível forçar o reenvio.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setBusy(true)
    setActionError(null)
    try {
      await deleteNfse(token, deleteTarget.id)
      setDeleteTarget(null)
      reload()
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Não foi possível excluir a NFS-e.')
    } finally {
      setBusy(false)
    }
  }

  async function handleViewDanfse(nfse: NfseRecord) {
    setBusyId(nfse.id)
    setActionError(null)
    try {
      const url = await fetchNfseFileUrl(token, nfse.id, 'danfse')
      setDanfseView({ nfse, url })
    } catch (err) {
      showActionError(err, 'Não foi possível abrir o DANFSe.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleViewXml(nfse: NfseRecord) {
    setBusyId(nfse.id)
    setActionError(null)
    try {
      const xml = await fetchNfseXmlText(token, nfse.id)
      setXmlView({ nfse, xml })
    } catch (err) {
      showActionError(err, 'Não foi possível abrir o XML.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDownload(nfse: NfseRecord, type: 'xml' | 'danfse') {
    setBusyId(nfse.id)
    setActionError(null)
    try {
      await downloadNfseFile(token, nfse, type)
    } catch (err) {
      showActionError(err, `Não foi possível baixar o ${type === 'xml' ? 'XML' : 'DANFSe'}.`)
    } finally {
      setBusyId(null)
    }
  }

  function closeCancel() {
    setCancelTarget(null)
    setCancelReasonCode(1)
    setCancelReason('')
    setCancelError(null)
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return
    if (cancelReason.trim().length < 15) {
      setCancelError('A justificativa precisa ter pelo menos 15 caracteres.')
      return
    }
    setCancelling(true)
    setCancelError(null)
    try {
      await cancelNfse(token, cancelTarget.id, cancelReasonCode, cancelReason.trim())
      closeCancel()
      reload()
    } catch (err) {
      setCancelError(formatNfeProviderError(err, 'Não foi possível cancelar a NFS-e.'))
    } finally {
      setCancelling(false)
    }
  }

  function openLogs(nfse: NfseRecord) {
    setLogsTarget(nfse)
    setLoadingLogs(true)
    fetchNfseLogs(token, nfse.id)
      .then(setLogs)
      .catch(() => setLogs([]))
      .finally(() => setLoadingLogs(false))
  }

  function buildActions(nfse: NfseRecord): RowAction[] {
    const actions: RowAction[] = []
    if (nfse.status === 3) {
      actions.push({
        key: 'view-error',
        label: 'Ver erro',
        icon: <AlertTriangleIcon className="h-4 w-4" />,
        tone: 'warning',
        onClick: () => setErrorTarget(nfse),
      })
    }
    if ([0, 3].includes(nfse.status)) {
      actions.push({ key: 'edit', label: 'Editar', icon: <PencilIcon className="h-4 w-4" />, onClick: () => onEdit(nfse) })
      actions.push({
        key: 'send',
        label: 'Enviar',
        icon: <FileTextIcon className="h-4 w-4" />,
        onClick: () => handleSend(nfse),
      })
    }
    if ([1, 3].includes(nfse.status)) {
      actions.push({
        key: 'force-send',
        label: 'Forçar reenvio',
        icon: <RefreshIcon className="h-4 w-4" />,
        onClick: () => handleForceSend(nfse),
      })
    }
    if ([2, 4].includes(nfse.status)) {
      actions.push(
        { key: 'view-danfse', label: 'Visualizar DANFSe', icon: <EyeIcon className="h-4 w-4" />, onClick: () => handleViewDanfse(nfse) },
        { key: 'view-xml', label: 'Visualizar XML', icon: <EyeIcon className="h-4 w-4" />, onClick: () => handleViewXml(nfse) },
        { key: 'danfse', label: 'Baixar DANFSe', icon: <DownloadIcon className="h-4 w-4" />, onClick: () => handleDownload(nfse, 'danfse') },
        { key: 'xml', label: 'Baixar XML', icon: <DownloadIcon className="h-4 w-4" />, onClick: () => handleDownload(nfse, 'xml') }
      )
    }
    if (nfse.status === 2) {
      actions.push({
        key: 'cancel',
        label: 'Cancelar',
        icon: <XCircleIcon className="h-4 w-4" />,
        tone: 'danger',
        onClick: () => setCancelTarget(nfse),
      })
    }
    actions.push({
      key: 'logs',
      label: 'Ver logs',
      icon: <FileTextIcon className="h-4 w-4" />,
      onClick: () => openLogs(nfse),
    })
    if ([0, 3].includes(nfse.status)) {
      actions.push({
        key: 'delete',
        label: 'Excluir',
        icon: <TrashIcon className="h-4 w-4" />,
        tone: 'danger',
        dividerBefore: true,
        onClick: () => setDeleteTarget(nfse),
      })
    }
    return actions
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold tracking-wide text-[var(--blue-700)] uppercase">Fiscal</p>
          <h1 className="mt-0.5 text-[22px] font-bold tracking-tight text-[var(--ink)]">Notas de Serviço (NFS-e)</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => {
                  setPage(1)
                  setPeriod(option.key)
                  setDateFrom('')
                  setDateTo('')
                }}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${
                  period === option.key && !dateFrom && !dateTo
                    ? 'bg-[var(--blue-500)] text-white'
                    : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onCreate}
            className="flex items-center gap-2 whitespace-nowrap rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[var(--blue-700)]"
          >
            <PlusIcon className="h-4 w-4" />
            Nova NFS-e
          </button>
        </div>
      </div>

      <NfsesSummaryCards
        session={session}
        company={company}
        search={search || undefined}
        dateStart={dateRange.start}
        dateEnd={dateRange.end}
        activeFilter={summaryFilter}
        onFilterChange={handleSummaryFilterChange}
        refreshKey={summaryRefreshKey}
      />

      {/* Atalho por mês: um clique filtra o mês inteiro pela data de emissão. */}
      <div className="-mb-2 flex items-center gap-x-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
        <div className="mr-2 flex flex-none items-center gap-0.5">
          <button
            type="button"
            onClick={() => setMonthsYear((year) => year - 1)}
            aria-label="Ano anterior"
            className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <ChevronLeftIcon className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center text-[12.5px] font-bold text-[var(--ink-soft)]">{monthsYear}</span>
          <button
            type="button"
            onClick={() => setMonthsYear((year) => year + 1)}
            aria-label="Próximo ano"
            className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <ChevronRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>
        {MONTH_LABELS.map((label, month) => {
          const range = monthRange(monthsYear, month)
          const now = new Date()
          const isCurrentMonthPeriod =
            !dateFrom && !dateTo && period === 'month' && monthsYear === now.getFullYear() && month === now.getMonth()
          const active = (dateFrom === range.start && dateTo === range.end) || isCurrentMonthPeriod
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                setPage(1)
                if (active) {
                  setDateFrom('')
                  setDateTo('')
                  if (isCurrentMonthPeriod) setPeriod('all')
                  return
                }
                setDateFrom(range.start)
                setDateTo(range.end)
              }}
              className={`flex-none rounded-lg px-2.5 py-1 text-[12.5px] font-semibold transition ${
                active ? 'bg-[var(--blue-500)] text-white' : 'text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
          <SearchIcon className="h-4 w-4 flex-none text-[var(--muted)]" />
          <input
            type="text"
            placeholder="Buscar por número, chave, tomador ou serviço"
            value={search}
            onChange={(event) => {
              setPage(1)
              setSearch(event.target.value)
            }}
            className="w-full bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            value={status}
            onChange={(value) => {
              setPage(1)
              setStatus(value)
              setSummaryFilter(null)
            }}
          >
            <option value="">Todos os status</option>
            {status.includes(',') && <option value={status}>Em aberto</option>}
            {Object.entries(NFSE_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 sm:flex-none">
          <span className="text-[12px] font-semibold text-[var(--muted)]">De</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => changePage1(setDateFrom)(event.target.value)}
            aria-label="Data inicial"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ink)] focus:outline-none sm:flex-none"
          />
          <span className="text-[12px] font-semibold text-[var(--muted)]">até</span>
          <input
            type="date"
            value={dateTo}
            onChange={(event) => changePage1(setDateTo)(event.target.value)}
            aria-label="Data final"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ink)] focus:outline-none sm:flex-none"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setPage(1)
                setDateFrom('')
                setDateTo('')
              }}
              aria-label="Limpar datas"
              className="rounded-md p-0.5 text-[var(--muted)] hover:text-[var(--red-500)]"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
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
            Nenhuma NFS-e encontrada{search ? ` para "${search}"` : ''} no período.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2.5 sm:hidden">
              {items.map((nfse) => (
                <div key={nfse.id} className="rounded-xl border border-[var(--border)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="min-w-0 truncate text-[13.5px] font-bold text-[var(--ink)]">
                        {nfse.razao_social_tomador ?? nfse.people?.name ?? '—'}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[12px] text-[var(--muted)]">{nfse.descricao_servico}</p>
                      <p className="mt-0.5 text-[12px] text-[var(--ink-soft)]">
                        {nfse.numero_nfse ? `Nº ${nfse.numero_nfse} · ` : ''}
                        {formatDateTime(nfse.data_emissao ?? nfse.created_at)}
                      </p>
                    </div>
                    <div className="flex flex-none items-start gap-1.5">
                      <div className="flex flex-col items-end gap-1.5">
                        <span className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${statusTone(nfse.status)}`}>
                          {busyId === nfse.id ? 'Processando…' : NFSE_STATUS_LABELS[nfse.status] ?? '—'}
                        </span>
                        <span className="text-[13.5px] font-bold text-[var(--ink)]">
                          {formatCurrency(Number(nfse.valor_servico))}
                        </span>
                      </div>
                      <RowActionsMenu actions={buildActions(nfse)} />
                    </div>
                  </div>
                  {nfse.status === 3 && nfse.mensagem_sefaz && (
                    <p className="mt-2 line-clamp-2 text-[11.5px] text-[var(--red-500)]">{nfse.mensagem_sefaz}</p>
                  )}
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold tracking-wide text-[var(--muted)] uppercase">
                    <th className="pb-2.5 pl-3">Número</th>
                    <th className="pb-2.5">Tomador</th>
                    <th className="pb-2.5">Serviço</th>
                    <th className="pb-2.5">Emissão</th>
                    <th className="pb-2.5 text-right">Valor</th>
                    <th className="pb-2.5">Status</th>
                    <th className="pb-2.5 pr-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((nfse, index) => (
                    <tr
                      key={nfse.id}
                      className={`border-b border-[var(--border)] transition-colors last:border-none hover:bg-[var(--blue-100)] ${
                        index % 2 === 1 ? 'bg-[var(--page)]' : ''
                      }`}
                    >
                      <td className="py-2.5 pl-3 font-mono text-[var(--ink-soft)]">{nfse.numero_nfse ?? '—'}</td>
                      <td className="py-2.5 font-medium text-[var(--ink)]">
                        {nfse.razao_social_tomador ?? nfse.people?.name ?? '—'}
                      </td>
                      <td className="max-w-[260px] truncate py-2.5 text-[var(--ink-soft)]">{nfse.descricao_servico}</td>
                      <td className="py-2.5 whitespace-nowrap text-[var(--ink-soft)]">
                        {formatDateTime(nfse.data_emissao ?? nfse.created_at)}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-[var(--ink)]">
                        {formatCurrency(Number(nfse.valor_servico))}
                      </td>
                      <td className="py-2.5">
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone(nfse.status)}`}>
                          {busyId === nfse.id ? 'Processando…' : NFSE_STATUS_LABELS[nfse.status] ?? '—'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <RowActionsMenu actions={buildActions(nfse)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && items.length > 0 && (
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[12px] text-[var(--muted)]">{meta.total} NFS-e no total</p>
            {meta.lastPage > 1 && <div className="flex items-center gap-2">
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
            </div>}
          </div>
        )}
      </div>

      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeCancel}>
          <div
            className="w-full max-w-[440px] rounded-2xl bg-[var(--surface)] p-6 shadow-[var(--card-shadow)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-[15px] font-bold text-[var(--ink)]">
              Cancelar NFS-e nº {cancelTarget.numero_nfse ?? cancelTarget.code}
            </h2>
            <p className="mt-1 text-[12.5px] text-[var(--muted)]">
              O cancelamento é enviado ao Ambiente Nacional da NFS-e e não pode ser desfeito.
            </p>
            <label className="mt-3 flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[var(--ink-soft)]">Motivo</span>
              <Select value={String(cancelReasonCode)} onChange={(value) => setCancelReasonCode(Number(value))}>
                {Object.entries(NFSE_CANCEL_REASONS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
            <textarea
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              rows={3}
              placeholder="Justificativa (mínimo 15 caracteres)"
              className="mt-3 w-full rounded-xl bg-[var(--page)] px-3.5 py-2.5 text-[13.5px] text-[var(--ink)] ring-1 ring-transparent transition placeholder:text-[var(--muted)] focus:outline-none focus:ring-[var(--blue-300)]"
            />
            {cancelError && (
              <p className="mt-2 whitespace-pre-wrap text-[12.5px] font-medium text-[var(--red-500)]">{cancelError}</p>
            )}
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelling}
                className="rounded-xl bg-[var(--red-500)] px-5 py-2.5 text-[13.5px] font-bold text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {cancelling ? 'Cancelando…' : 'Confirmar cancelamento'}
              </button>
              <button
                type="button"
                onClick={closeCancel}
                className="rounded-xl px-4 py-2.5 text-[13.5px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                Voltar
              </button>
            </div>
          </div>
        </div>
      )}

      {danfseView && (
        <DocumentViewerModal
          documents={[
            {
              title: `DANFSe — NFS-e nº ${danfseView.nfse.numero_nfse ?? danfseView.nfse.code ?? ''}`,
              url: danfseView.url,
              fileName: `${danfseView.nfse.chave_nfse || danfseView.nfse.id}-nfse.pdf`,
              type: 'pdf',
            },
          ]}
          index={0}
          onIndexChange={() => {}}
          onClose={() => {
            URL.revokeObjectURL(danfseView.url)
            setDanfseView(null)
          }}
        />
      )}

      {xmlView && (
        <NfeXmlViewerModal
          title={`XML — NFS-e nº ${xmlView.nfse.numero_nfse ?? xmlView.nfse.code ?? ''}`}
          xml={xmlView.xml}
          onDownload={() => handleDownload(xmlView.nfse, 'xml')}
          onClose={() => setXmlView(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir NFS-e"
        message={`Tem certeza que deseja excluir a NFS-e de "${deleteTarget?.razao_social_tomador ?? deleteTarget?.people?.name ?? ''}"? Essa ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {errorTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setErrorTarget(null)}>
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-[var(--card-shadow)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-5">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[var(--amber-100)] text-[var(--amber-500)]">
                  <AlertTriangleIcon className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[15px] font-bold text-[var(--ink)]">Retorno da NFS-e #{errorTarget.code}</h2>
                  <p className="text-[12px] text-[var(--muted)]">
                    {errorTarget.razao_social_tomador ?? errorTarget.people?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setErrorTarget(null)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]"
                aria-label="Fechar"
              >
                <XCircleIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="mb-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--border)] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Status</p>
                  <p className="mt-1 text-[13px] font-semibold text-[var(--amber-500)]">Erro no envio</p>
                </div>
                <div className="rounded-xl border border-[var(--border)] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Provedor</p>
                  <p className="mt-1 text-[13px] font-semibold text-[var(--ink)]">
                    {errorTarget.numero_dps ? `DPS ${errorTarget.serie_dps ?? '—'}/${errorTarget.numero_dps}` : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border)] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Valor</p>
                  <p className="mt-1 text-[13px] font-semibold text-[var(--ink)]">
                    {formatCurrency(Number(errorTarget.valor_servico ?? 0))}
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl bg-[var(--amber-100)]">
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--amber-500)]">
                    Mensagem retornada
                  </p>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(formatNfeMensagemSefaz(errorTarget.mensagem_sefaz))}
                    className="flex items-center gap-1.5 rounded-lg bg-[var(--surface)] px-2.5 py-1.5 text-[11.5px] font-bold text-[var(--amber-500)] hover:bg-white"
                  >
                    <CopyIcon className="h-3.5 w-3.5" />
                    Copiar
                  </button>
                </div>
                <pre className="max-h-[45vh] overflow-auto whitespace-pre-wrap break-words px-4 py-3 text-[12.5px] leading-6 text-[var(--ink)]">
                  {formatNfeMensagemSefaz(errorTarget.mensagem_sefaz)}
                </pre>
              </div>
            </div>

            <div className="border-t border-[var(--border)] p-4">
              <button
                type="button"
                onClick={() => setErrorTarget(null)}
                className="w-full rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white hover:bg-[var(--blue-700)] sm:w-auto"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {logsTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setLogsTarget(null)}>
          <div
            className="flex max-h-[80vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-[var(--card-shadow)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
              <h2 className="text-[15px] font-bold text-[var(--ink)]">Logs de envio</h2>
              <button
                type="button"
                onClick={() => setLogsTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {loadingLogs ? (
                <p className="text-[13px] text-[var(--muted)]">Carregando…</p>
              ) : logs.length === 0 ? (
                <p className="text-[13px] text-[var(--muted)]">Nenhum log registrado ainda.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {logs.map((log) => (
                    <div key={log.id} className="rounded-xl bg-[var(--page)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-bold text-[var(--ink)]">{log.action}</span>
                        <span className="text-[11px] text-[var(--muted)]">{formatDateTime(log.created_at)}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] uppercase tracking-wide text-[var(--muted)]">
                        {log.phase === 'consult' ? 'Consulta' : 'Envio'}
                        {log.http_status ? ` · HTTP ${log.http_status}` : ''}
                      </p>
                      {log.error_message && (
                        <p className="mt-1.5 text-[12px] text-[var(--red-500)]">{log.error_message}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <PendenciesDialog pendencies={pendencies} onClose={() => setPendencies(null)} />

      {actionError && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[var(--red-500)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
          {actionError}
        </div>
      )}
    </div>
  )
}
