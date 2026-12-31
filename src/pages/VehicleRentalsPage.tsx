import { useEffect, useMemo, useState } from 'react'
import {
  fetchSales,
  deleteSale,
  RENTAL_FREQUENCY_LABELS,
  VEHICLE_RENTAL_STATUS_LABELS,
  type SaleRecord,
  type VehicleRentalContractRecord,
} from '../lib/sales'
import { formatCurrency, formatDate, formatDateTime } from '../lib/format'
import { effectiveRentalEnd } from '../lib/rentalPlots'
import { ApiError } from '../lib/api'
import { getCached, setCached } from '../lib/cache'
import { fetchConfig } from '../lib/config'
import { useRowSelection } from '../hooks/useRowSelection'
import { SearchIcon, PlusIcon, PencilIcon, TrashIcon, PrinterIcon, TruckIcon, WhatsappIcon, RouteIcon, RefreshIcon, EyeIcon } from '../components/icons'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { RowActionsMenu, type RowAction } from '../components/RowActionsMenu'
import { SaleContractPreviewModal } from '../components/SaleContractPreviewModal'
import { SaleSendContractModal } from '../components/SaleSendContractModal'
import { SaleQuitacaoPreviewModal } from '../components/SaleQuitacaoPreviewModal'
import { ListEntityDateFilters, type EntityPick } from '../components/ListEntityDateFilters'
import { MonthFilterBar } from '../components/MonthFilterBar'
import { RentalOperationModal, type OperationMode } from '../components/RentalOperationModal'
import { RenewRentalModal } from '../components/RenewRentalModal'
import { RentalDetailsModal } from '../components/RentalDetailsModal'
import { SortableTh } from '../components/SortableTh'
import type { AuthSession, AuthCompany } from '../lib/auth'

function periodOverlaps(startDate: string | null | undefined, endDate: string | null | undefined, from: string, to: string): boolean {
  const start = startDate ? startDate.slice(0, 10) : undefined
  const end = endDate ? endDate.slice(0, 10) : undefined
  if (from && end && end < from) return false
  if (to && start && start > to) return false
  return true
}

function dateInRange(dateStr: string | null | undefined, from: string, to: string): boolean {
  if (!dateStr) return false
  const date = dateStr.slice(0, 10)
  if (from && date < from) return false
  if (to && date > to) return false
  return true
}

type RentalDateType = 'period' | 'pickup' | 'return'

const DATE_TYPE_OPTIONS: { value: RentalDateType; label: string }[] = [
  { value: 'period', label: 'Período de locação' },
  { value: 'pickup', label: 'Data de retirada' },
  { value: 'return', label: 'Data de devolução' },
]

type SortField = 'code' | 'period' | 'value' | 'total' | 'status'

interface VehicleRentalsPageProps {
  session: AuthSession
  company: AuthCompany
  onCreate: () => void
  onEdit: (sale: SaleRecord) => void
}

const PAGE_SIZE = 10

interface StatusBucket {
  key: string
  status: number
  label: string
  barVar: string
  textVar: string
}

// Pendente (0) e Retirado (1) ainda estão em andamento; Devolvido (2) é
// histórico encerrado — "ativos" agrupa os dois primeiros.
const ACTIVE_STATUSES = [0, 1]

const STATUS_BUCKETS: StatusBucket[] = [
  { key: '0', status: 0, label: 'Pendentes', barVar: '--amber-500', textVar: '--amber-500' },
  { key: '1', status: 1, label: 'Retirados', barVar: '--blue-500', textVar: '--blue-700' },
  { key: '2', status: 2, label: 'Devolvidos', barVar: '--green-600', textVar: '--green-600' },
]

function statusTone(status: number): string {
  if (status === 2) return 'bg-[var(--green-100)] text-[var(--green-600)]'
  if (status === 1) return 'bg-[var(--blue-100)] text-[var(--blue-700)]'
  return 'bg-[var(--amber-100)] text-[var(--amber-500)]'
}

function vehicleLabel(sale: SaleRecord): string {
  const modelParts = [sale.vehicle?.brand, sale.vehicle?.model].filter(Boolean)
  const model = modelParts.join(' ')
  const plate = sale.vehicle?.license_plate
  if (model && plate) return `${model} · ${plate}`
  return model || plate || '—'
}

function frequencyLabel(frequency?: string | null): string {
  if (!frequency) return '—'
  return RENTAL_FREQUENCY_LABELS[frequency] ?? frequency
}

interface RentalDueInfo {
  status: 'vencido' | 'vence_hoje' | 'em_dia'
  days: number
}

// Mesma lógica visual do módulo de Empréstimo (computeNextDue em
// loanModalities.ts): compara a data de fim com hoje, em horário local (por
// isso o "T00:00:00" — sem isso o parser trata como UTC e a data pode virar
// o dia anterior aqui no fuso do Brasil). Devolvido (status 2) não tem
// vencimento a acompanhar — o aluguel já encerrou de fato.
function rentalDueInfo(contract: VehicleRentalContractRecord): RentalDueInfo | null {
  if (Number(contract.status) === 2 || !contract.endDate) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const due = new Date(`${contract.endDate.slice(0, 10)}T00:00:00`)
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000)

  if (diffDays < 0) return { status: 'vencido', days: -diffDays }
  if (diffDays === 0) return { status: 'vence_hoje', days: 0 }
  return { status: 'em_dia', days: diffDays }
}

function RentalDueBadge({ contract }: { contract: VehicleRentalContractRecord }) {
  const info = rentalDueInfo(contract)
  if (!info) return null

  if (info.status === 'vencido') {
    return (
      <p className="text-[11px] font-bold text-[var(--red-500)]">
        {info.days === 1 ? 'Vencido há 1 dia' : `Vencido há ${info.days} dias`}
      </p>
    )
  }
  if (info.status === 'vence_hoje') {
    return <p className="text-[11px] font-bold text-[var(--amber-500)]">Vence hoje</p>
  }
  return (
    <p className="text-[11px] text-[var(--muted)]">
      {info.days === 1 ? 'Vence em 1 dia' : `Vence em ${info.days} dias`}
    </p>
  )
}

const rentalEffectiveEnd = effectiveRentalEnd

function rentalUnits(contract: VehicleRentalContractRecord): number | null {
  const endDate = rentalEffectiveEnd(contract)
  if (!contract.startDate || !endDate) return null
  const start = new Date(contract.startDate)
  const end = new Date(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null

  const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))

  if (contract.rentalFrequency === 'daily') {
    return Math.max(1, diffDays)
  }
  if (contract.rentalFrequency === 'weekly') {
    return Math.max(1, Math.ceil(diffDays / 7))
  }
  // monthly (padrão)
  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth())
  if (end.getDate() < start.getDate()) months -= 1
  return Math.max(1, months)
}

function rentalUnitsLabel(frequency: string | undefined, units: number): string {
  if (frequency === 'daily') return `${units} ${units === 1 ? 'diária' : 'diárias'}`
  if (frequency === 'weekly') return `${units} ${units === 1 ? 'semana' : 'semanas'}`
  return `${units} ${units === 1 ? 'mês' : 'meses'}`
}

// Em aluguel com opção de compra o valor pago por período é a parcela do
// financiamento do veículo (valor total / nº de parcelas), não o monthlyValue
// bruto — que nesses contratos costuma guardar o valor total do veículo.
function rentalPeriodValue(contract: VehicleRentalContractRecord): number | null {
  if (contract.purchaseOption) {
    if (!contract.vehicleTotalValue || !contract.installmentCount) return null
    return contract.vehicleTotalValue / contract.installmentCount
  }
  return contract.monthlyValue ?? null
}

function rentalTotalValue(contract: VehicleRentalContractRecord): number | null {
  if (contract.purchaseOption) {
    return contract.vehicleTotalValue ?? null
  }
  const units = rentalUnits(contract)
  if (units === null || !contract.monthlyValue) return null
  return units * contract.monthlyValue
}

export function VehicleRentalsPage({ session, company, onCreate, onEdit }: VehicleRentalsPageProps) {
  const [search, setSearch] = useState('')
  const [detailedInspectionRequired, setDetailedInspectionRequired] = useState(false)
  const [operationTarget, setOperationTarget] = useState<{ sale: SaleRecord; mode: OperationMode } | null>(null)
  const [statusFilter, setStatusFilter] = useState('active')
  const [vehicleFilter, setVehicleFilter] = useState<EntityPick | null>(null)
  const [personFilter, setPersonFilter] = useState<EntityPick | null>(null)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [dateType, setDateType] = useState<RentalDateType>('period')
  // Padrão: quem está vencendo primeiro aparece no topo — é o que importa
  // no dia a dia (saber quem precisa renovar/devolver logo).
  const [sortField, setSortField] = useState<SortField>('period')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const { selected, toggle, toggleAll, clear, setSelected } = useRowSelection()
  const [deleteTarget, setDeleteTarget] = useState<SaleRecord | null>(null)
  const [deletingSelected, setDeletingSelected] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [contractSale, setContractSale] = useState<SaleRecord | null>(null)
  const [detailsSaleId, setDetailsSaleId] = useState<string | null>(null)
  const [sendContractSale, setSendContractSale] = useState<SaleRecord | null>(null)
  const [quitacaoSale, setQuitacaoSale] = useState<SaleRecord | null>(null)
  const [renewSale, setRenewSale] = useState<SaleRecord | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    if (!feedback) return
    const timeout = setTimeout(() => setFeedback(null), feedback.tone === 'error' ? 10000 : 3200)
    return () => clearTimeout(timeout)
  }, [feedback])

  useEffect(() => {
    let cancelled = false
    fetchConfig(session.token.token, company.id)
      .then((config) => {
        if (!cancelled) setDetailedInspectionRequired(Boolean(config.vehicle_inspection_detailed_required))
      })
      .catch(() => {
        if (!cancelled) setDetailedInspectionRequired(false)
      })
    return () => {
      cancelled = true
    }
  }, [session.token.token, company.id])

  useEffect(() => {
    let cancelled = false
    const cacheKey = `vehicle-rentals:${company.id}`
    const cached = getCached<SaleRecord[]>(cacheKey)

    if (cached) {
      setSales(cached)
      setLoading(false)
    } else {
      setLoading(true)
    }
    setError(null)

    fetchSales(session.token.token, company.id, { limit: 5000, scope: 'rental' })
      .then((res) => {
        if (cancelled) return
        const rentals = (res.data || []).filter((sale) => sale.vehicleRentalContract)
        setSales(rentals)
        setCached(cacheKey, rentals)
        clear()
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError ? err.message : 'Não foi possível carregar os aluguéis.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company.id, session.token.token])

  useEffect(() => {
    setPage(1)
  }, [search, statusFilter, vehicleFilter, personFilter, dateFrom, dateTo, dateType, sortField, sortDirection])

  function reload() {
    fetchSales(session.token.token, company.id, { limit: 5000, scope: 'rental' })
      .then((res) => {
        const rentals = (res.data || []).filter((sale) => sale.vehicleRentalContract)
        setSales(rentals)
        setCached(`vehicle-rentals:${company.id}`, rentals)
      })
      .catch(() => {})
  }

  const bucketStats = useMemo(() => {
    const stats: Record<string, { count: number; total: number }> = {}
    for (const bucket of STATUS_BUCKETS) {
      const matching = sales.filter((sale) => Number(sale.vehicleRentalContract?.status ?? 0) === bucket.status)
      stats[bucket.key] = {
        count: matching.length,
        total: matching.reduce((sum, sale) => sum + (sale.vehicleRentalContract ? rentalPeriodValue(sale.vehicleRentalContract) ?? 0 : 0), 0),
      }
    }
    // "Ativos" = ainda não devolvidos (Pendente ou Retirado) — é o que
    // interessa no dia a dia, por isso é o filtro padrão da tela.
    const activeSales = sales.filter((sale) => ACTIVE_STATUSES.includes(Number(sale.vehicleRentalContract?.status ?? 0)))
    stats.active = {
      count: activeSales.length,
      total: activeSales.reduce((sum, sale) => sum + (sale.vehicleRentalContract ? rentalPeriodValue(sale.vehicleRentalContract) ?? 0 : 0), 0),
    }
    stats.total = {
      count: sales.length,
      total: sales.reduce((sum, sale) => sum + (sale.vehicleRentalContract ? rentalPeriodValue(sale.vehicleRentalContract) ?? 0 : 0), 0),
    }
    return stats
  }, [sales])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return sales.filter((sale) => {
      const contract = sale.vehicleRentalContract
      const status = Number(contract?.status ?? 0)
      if (statusFilter === 'active' && !ACTIVE_STATUSES.includes(status)) return false
      if (statusFilter !== 'total' && statusFilter !== 'active' && status !== Number(statusFilter)) return false
      if (vehicleFilter && sale.vehicle?.id !== vehicleFilter.id) return false
      if (personFilter && contract?.renter?.id !== personFilter.id) return false
      if (dateFrom || dateTo) {
        if (dateType === 'pickup') {
          if (!dateInRange(contract?.pickupDate, dateFrom, dateTo)) return false
        } else if (dateType === 'return') {
          if (!dateInRange(contract?.returnDate, dateFrom, dateTo)) return false
        } else if (!periodOverlaps(contract?.startDate, contract?.endDate, dateFrom, dateTo)) {
          return false
        }
      }
      if (!term) return true
      return (
        String(sale.internal_code ?? sale.code).includes(term) ||
        (contract?.renter?.name ?? '').toLowerCase().includes(term) ||
        (sale.vehicle?.license_plate ?? '').toLowerCase().includes(term)
      )
    })
  }, [sales, search, statusFilter, vehicleFilter, personFilter, dateFrom, dateTo, dateType])

  // Padrão vem de quem está vencendo primeiro (menor data de fim) — as
  // colunas clicáveis na tabela deixam reordenar por período/valor/status.
  const sorted = useMemo(() => {
    const items = [...filtered]
    const direction = sortDirection === 'asc' ? 1 : -1
    items.sort((a, b) => {
      const contractA = a.vehicleRentalContract
      const contractB = b.vehicleRentalContract
      switch (sortField) {
        case 'period': {
          // Sem data de fim vai sempre pro final da lista, não importa a
          // direção — não tem "vencimento" pra comparar.
          const aTime = contractA?.endDate ? new Date(contractA.endDate).getTime() : Number.POSITIVE_INFINITY
          const bTime = contractB?.endDate ? new Date(contractB.endDate).getTime() : Number.POSITIVE_INFINITY
          if (aTime === Number.POSITIVE_INFINITY && bTime === Number.POSITIVE_INFINITY) return 0
          if (aTime === Number.POSITIVE_INFINITY) return 1
          if (bTime === Number.POSITIVE_INFINITY) return -1
          return (aTime - bTime) * direction
        }
        case 'value': {
          const aValue = contractA ? rentalPeriodValue(contractA) ?? 0 : 0
          const bValue = contractB ? rentalPeriodValue(contractB) ?? 0 : 0
          return (aValue - bValue) * direction
        }
        case 'total': {
          const aValue = contractA ? rentalTotalValue(contractA) ?? 0 : 0
          const bValue = contractB ? rentalTotalValue(contractB) ?? 0 : 0
          return (aValue - bValue) * direction
        }
        case 'status': {
          const aStatus = Number(contractA?.status ?? 0)
          const bStatus = Number(contractB?.status ?? 0)
          return (aStatus - bStatus) * direction
        }
        case 'code':
        default: {
          const aCode = Number(a.internal_code ?? a.code ?? 0)
          const bCode = Number(b.internal_code ?? b.code ?? 0)
          return (aCode - bCode) * direction
        }
      }
    })
    return items
  }, [filtered, sortField, sortDirection])

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection((current) => (current === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortField(field)
      setSortDirection('desc')
    }
  }

  const lastPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const visible = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    const deletedId = deleteTarget.id
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteSale(session.token.token, deletedId)
      setDeleteTarget(null)
      setSales((prev) => prev.filter((sale) => sale.id !== deletedId))
      reload()
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Não foi possível excluir o aluguel.')
    } finally {
      setDeleting(false)
    }
  }

  async function handleConfirmDeleteSelected() {
    const deletedIds = new Set(selected)
    setDeleting(true)
    setDeleteError(null)
    try {
      await Promise.all(Array.from(selected).map((id) => deleteSale(session.token.token, id)))
      setDeletingSelected(false)
      setSales((prev) => prev.filter((sale) => !deletedIds.has(sale.id)))
      setSelected(new Set())
      reload()
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Não foi possível excluir os aluguéis selecionados.')
    } finally {
      setDeleting(false)
    }
  }

  function buildRowActions(sale: SaleRecord): RowAction[] {
    const status = Number(sale.vehicleRentalContract?.status ?? 0)
    const operationAction: RowAction[] =
      status === 0 || status === 1
        ? [
            {
              key: 'operation',
              label: status === 0 ? 'Registrar entrega' : 'Registrar devolução',
              icon: <RouteIcon className="h-4 w-4" />,
              onClick: () => setOperationTarget({ sale, mode: status === 0 ? 'pickup' : 'return' }),
            },
          ]
        : []
    const renewAction: RowAction[] =
      // Aluguel que já tem período seguinte não renova de novo: renova-se o período em andamento.
      (status === 1 || status === 2) && !sale.vehicleRentalContract?.purchaseOption && !sale.meta?.has_next_period
        ? [
            {
              key: 'renew',
              label: 'Renovar',
              icon: <RefreshIcon className="h-4 w-4" />,
              onClick: () => setRenewSale(sale),
            },
          ]
        : []
    return [
      {
        key: 'details',
        label: 'Detalhes',
        icon: <EyeIcon className="h-4 w-4" />,
        onClick: () => setDetailsSaleId(sale.id),
      },
      {
        key: 'edit',
        label: 'Editar',
        icon: <PencilIcon className="h-4 w-4" />,
        onClick: () => onEdit(sale),
      },
      ...operationAction,
      ...renewAction,
      {
        key: 'contract',
        label: 'Visualizar contrato',
        icon: <PrinterIcon className="h-4 w-4" />,
        onClick: () => setContractSale(sale),
      },
      {
        key: 'send-contract',
        label: 'Enviar contrato',
        icon: <WhatsappIcon className="h-4 w-4" />,
        onClick: () => setSendContractSale(sale),
      },
      {
        key: 'quitacao',
        label: 'Nota de Quitação',
        icon: <PrinterIcon className="h-4 w-4" />,
        onClick: () => setQuitacaoSale(sale),
      },
      {
        key: 'delete',
        label: 'Deletar',
        icon: <TrashIcon className="h-4 w-4" />,
        tone: 'danger',
        dividerBefore: true,
        onClick: () => setDeleteTarget(sale),
      },
    ]
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold tracking-wide text-[var(--blue-700)] uppercase">Principal</p>
          <h1 className="mt-0.5 text-[22px] font-bold tracking-tight text-[var(--ink)]">Aluguel de veículos</h1>
        </div>
        <button
          type="button"
          onClick={onCreate}
          className="flex items-center gap-2 rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[var(--blue-700)]"
        >
          <PlusIcon className="h-4 w-4" />
          Novo aluguel
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--card-shadow)]">
        <div className="grid grid-cols-2 divide-y divide-[var(--border)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`relative py-5 text-center transition-all duration-300 hover:bg-[var(--page)] ${
              statusFilter !== 'active' ? 'opacity-40' : ''
            }`}
          >
            <span
              className="absolute left-0 right-0 top-0 bg-[var(--indigo-500)] transition-all duration-300"
              style={{ height: statusFilter === 'active' ? 6 : 0 }}
            />
            <dt className="text-[12px] font-semibold text-[var(--muted)]">
              Ativos ({bucketStats.active?.count ?? 0})
            </dt>
            <dd className="mt-1 text-[17px] font-bold tracking-tight text-[var(--indigo-500)]">
              {formatCurrency(bucketStats.active?.total ?? 0)}
            </dd>
          </button>
          {STATUS_BUCKETS.map((bucket) => {
            const stats = bucketStats[bucket.key] ?? { count: 0, total: 0 }
            const isActive = statusFilter === bucket.key
            const dimmed = statusFilter !== 'total' && !isActive
            return (
              <button
                key={bucket.key}
                type="button"
                onClick={() => setStatusFilter(bucket.key)}
                className={`relative py-5 text-center transition-all duration-300 hover:bg-[var(--page)] ${
                  dimmed ? 'opacity-40' : ''
                }`}
              >
                <span
                  className="absolute left-0 right-0 top-0 transition-all duration-300"
                  style={{ height: isActive ? 6 : 0, backgroundColor: `var(${bucket.barVar})` }}
                />
                <dt className="text-[12px] font-semibold text-[var(--muted)]">
                  {bucket.label} ({stats.count})
                </dt>
                <dd className="mt-1 text-[17px] font-bold tracking-tight" style={{ color: `var(${bucket.textVar})` }}>
                  {formatCurrency(stats.total)}
                </dd>
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setStatusFilter('total')}
            className="relative py-5 text-center transition-all duration-300 hover:bg-[var(--page)]"
          >
            <span
              className="absolute left-0 right-0 top-0 bg-[var(--ink)] transition-all duration-300"
              style={{ height: statusFilter === 'total' ? 6 : 0 }}
            />
            <dt className="text-[12px] font-semibold text-[var(--muted)]">
              Total ({bucketStats.total?.count ?? 0})
            </dt>
            <dd className="mt-1 text-[17px] font-bold tracking-tight text-[var(--ink)]">
              {formatCurrency(bucketStats.total?.total ?? 0)}
            </dd>
          </button>
        </div>
      </div>

      <MonthFilterBar
        dateFrom={dateFrom}
        dateTo={dateTo}
        onChange={(start, end) => {
          setDateFrom(start)
          setDateTo(end)
        }}
      />

      <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
        <SearchIcon className="h-4 w-4 flex-none text-[var(--muted)]" />
        <input
          type="text"
          placeholder="Buscar por código, locatário ou placa"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
        />
      </div>

      <ListEntityDateFilters
        session={session}
        company={company}
        vehicle={vehicleFilter}
        onVehicleChange={setVehicleFilter}
        person={personFilter}
        onPersonChange={setPersonFilter}
        personLabel="Locatário"
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        dateTypeOptions={DATE_TYPE_OPTIONS}
        dateType={dateType}
        onDateTypeChange={(value) => setDateType(value as RentalDateType)}
      />

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--blue-100)] px-4 py-3">
          <span className="text-[13px] font-bold text-[var(--blue-700)]">
            {selected.size} selecionado{selected.size === 1 ? '' : 's'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDeletingSelected(true)}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-bold text-[var(--red-500)] hover:bg-white"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              Excluir selecionados
            </button>
            <button
              type="button"
              onClick={clear}
              className="rounded-xl px-3.5 py-2 text-[12.5px] font-semibold text-[var(--blue-700)] hover:underline"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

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
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-[13.5px] text-[var(--muted)]">
            Nenhum aluguel encontrado{search ? ` para "${search}"` : ''}.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2.5 sm:hidden">
              {visible.map((sale) => {
                const contract = sale.vehicleRentalContract!
                const units = rentalUnits(contract)
                const periodValue = rentalPeriodValue(contract)
                const total = rentalTotalValue(contract)
                const dueInfo = rentalDueInfo(contract)
                return (
                  <div
                    key={sale.id}
                    className={`rounded-xl border border-[var(--border)] p-3 ${
                      selected.has(sale.id) ? 'bg-[var(--blue-100)]' : 'bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selected.has(sale.id)}
                        onChange={() => toggle(sale.id)}
                        className="mt-0.5 h-4 w-4 flex-none accent-[var(--blue-500)]"
                        aria-label={`Selecionar aluguel ${sale.internal_code ?? sale.code}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 truncate text-[13.5px] font-bold text-[var(--ink)]">
                            #{sale.internal_code ?? sale.code} · {contract.renter?.name || '—'}
                          </p>
                          <span className={`flex-none rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${statusTone(contract.status)}`}>
                            {VEHICLE_RENTAL_STATUS_LABELS[contract.status] ?? '—'}
                          </span>
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 truncate text-[12px] text-[var(--ink-soft)]">
                          <TruckIcon className="h-3.5 w-3.5 flex-none text-[var(--muted)]" />
                          {vehicleLabel(sale)}
                        </p>
                        <p
                          className={`mt-0.5 text-[12px] ${
                            dueInfo?.status === 'vencido' ? 'font-semibold text-[var(--red-500)]' : 'text-[var(--muted)]'
                          }`}
                        >
                          {contract.startDate ? formatDate(contract.startDate) : '—'}
                          {rentalEffectiveEnd(contract) ? ` – ${formatDate(rentalEffectiveEnd(contract)!)}` : ''}
                          {units !== null ? ` (${rentalUnitsLabel(contract.rentalFrequency, units)})` : ''}
                        </p>
                        <RentalDueBadge contract={contract} />
                        {contract.returnDate && (
                          <p className="text-[11px] font-semibold text-[var(--green-600)]">
                            Devolvido em {formatDateTime(contract.returnDate)}
                          </p>
                        )}
                        <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                          {contract.purchaseOption ? 'Parcela' : frequencyLabel(contract.rentalFrequency)}:{' '}
                          {periodValue !== null ? formatCurrency(periodValue) : '—'}
                          {total !== null && (
                            <>
                              {' · '}
                              <span className="font-bold text-[var(--green-600)]">Total: {formatCurrency(total)}</span>
                            </>
                          )}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onEdit(sale)}
                            className="flex items-center gap-1.5 rounded-lg bg-[var(--page)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink-soft)]"
                          >
                            <PencilIcon className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <RowActionsMenu actions={buildRowActions(sale)} />
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full table-fixed border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold tracking-wide text-[var(--muted)] uppercase">
                    <th className="w-10 pb-2.5 pl-3">
                      <input
                        type="checkbox"
                        checked={visible.length > 0 && visible.every((s) => selected.has(s.id))}
                        onChange={() => toggleAll(visible.map((s) => s.id))}
                        className="h-4 w-4 accent-[var(--blue-500)]"
                        aria-label="Selecionar todos"
                      />
                    </th>
                    <th className="w-[32%] px-2 pb-2.5">Locatário / Veículo</th>
                    <SortableTh
                      label="Período"
                      field="period"
                      className="w-[18%] px-2 pb-2.5"
                      activeField={sortField}
                      direction={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Valor"
                      field="value"
                      align="right"
                      className="w-[13%] px-2 pb-2.5 text-right"
                      activeField={sortField}
                      direction={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Valor total"
                      field="total"
                      align="right"
                      className="w-[13%] px-2 pb-2.5 text-right"
                      activeField={sortField}
                      direction={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Status"
                      field="status"
                      className="w-[11%] px-2 pb-2.5"
                      activeField={sortField}
                      direction={sortDirection}
                      onSort={handleSort}
                    />
                    <th className="w-10 pb-2.5 pr-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((sale, index) => {
                    const contract = sale.vehicleRentalContract!
                    const units = rentalUnits(contract)
                    const periodValue = rentalPeriodValue(contract)
                    const total = rentalTotalValue(contract)
                    const dueInfo = rentalDueInfo(contract)
                    return (
                      <tr
                        key={sale.id}
                        className={`border-b border-[var(--border)] align-top transition-colors last:border-none hover:bg-[var(--blue-100)] ${
                          index % 2 === 1 ? 'bg-[var(--page)]' : ''
                        } ${selected.has(sale.id) ? 'bg-[var(--blue-100)]' : ''}`}
                      >
                        <td className="py-2.5 pl-3">
                          <input
                            type="checkbox"
                            checked={selected.has(sale.id)}
                            onChange={() => toggle(sale.id)}
                            className="h-4 w-4 accent-[var(--blue-500)]"
                            aria-label={`Selecionar aluguel ${sale.internal_code ?? sale.code}`}
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex-none rounded-lg bg-[var(--blue-100)] px-2 py-1 text-[11px] font-bold text-[var(--blue-700)]">
                              #{sale.internal_code ?? sale.code}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]" title={contract.renter?.name}>
                                {contract.renter?.name || '—'}
                              </p>
                              <p
                                className="mt-1 flex items-center gap-1 truncate text-[12px] text-[var(--ink-soft)]"
                                title={vehicleLabel(sale)}
                              >
                                <TruckIcon className="h-3.5 w-3.5 flex-none text-[var(--muted)]" />
                                <span className="min-w-0 truncate">{vehicleLabel(sale)}</span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-[var(--ink-soft)]">
                          <p className={dueInfo?.status === 'vencido' ? 'font-semibold text-[var(--red-500)]' : undefined}>
                            {contract.startDate ? formatDate(contract.startDate) : '—'}
                            {rentalEffectiveEnd(contract) ? ` – ${formatDate(rentalEffectiveEnd(contract)!)}` : ''}
                          </p>
                          {units !== null && (
                            <p className="text-[11px] text-[var(--muted)]">
                              {rentalUnitsLabel(contract.rentalFrequency, units)}
                            </p>
                          )}
                          <RentalDueBadge contract={contract} />
                          {contract.returnDate && (
                            <p className="text-[11px] font-semibold text-[var(--green-600)]">
                              Devolvido em {formatDateTime(contract.returnDate)}
                            </p>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-semibold text-[var(--ink)]">
                          {periodValue !== null ? formatCurrency(periodValue) : '—'}
                          <span className="ml-1 text-[11px] font-normal text-[var(--muted)]">
                            {contract.purchaseOption ? '/parcela' : contract.rentalFrequency ? `/${frequencyLabel(contract.rentalFrequency).toLowerCase()}` : ''}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold text-[var(--green-600)]">
                          {total !== null ? formatCurrency(total) : '—'}
                        </td>
                        <td className="px-2 py-2.5">
                          <span className={`rounded-full px-2 py-1 text-[10.5px] font-bold leading-tight ${statusTone(contract.status)}`}>
                            {VEHICLE_RENTAL_STATUS_LABELS[contract.status] ?? '—'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <div className="flex items-center justify-end">
                            <RowActionsMenu actions={buildRowActions(sale)} />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && lastPage > 1 && (
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[12px] text-[var(--muted)]">{filtered.length} aluguéis no total</p>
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
                {page} / {lastPage}
              </span>
              <button
                type="button"
                disabled={page >= lastPage}
                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] disabled:opacity-40"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir aluguel"
        message={`Tem certeza que deseja excluir o aluguel #${deleteTarget?.internal_code ?? deleteTarget?.code}? Essa ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteTarget(null)
          setDeleteError(null)
        }}
      />

      <ConfirmDialog
        open={deletingSelected}
        title="Excluir selecionados"
        message={`Tem certeza que deseja excluir ${selected.size} aluguel${selected.size === 1 ? '' : 'éis'}? Essa ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        loading={deleting}
        onConfirm={handleConfirmDeleteSelected}
        onCancel={() => {
          setDeletingSelected(false)
          setDeleteError(null)
        }}
      />

      {deleteError && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[var(--red-500)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
          {deleteError}
        </div>
      )}

      <RentalDetailsModal
        open={Boolean(detailsSaleId)}
        session={session}
        saleId={detailsSaleId}
        onClose={() => setDetailsSaleId(null)}
      />
      <SaleContractPreviewModal
        open={Boolean(contractSale)}
        session={session}
        sale={contractSale}
        onClose={() => setContractSale(null)}
      />

      <SaleSendContractModal
        open={Boolean(sendContractSale)}
        session={session}
        company={company}
        sale={sendContractSale}
        onClose={() => setSendContractSale(null)}
        onSent={(message, tone = 'success') => {
          setFeedback({ tone, message })
          reload()
        }}
      />

      <SaleQuitacaoPreviewModal
        open={Boolean(quitacaoSale)}
        session={session}
        sale={quitacaoSale}
        onClose={() => setQuitacaoSale(null)}
      />

      <RenewRentalModal
        open={Boolean(renewSale)}
        session={session}
        company={company}
        sale={renewSale}
        onClose={() => setRenewSale(null)}
        onSuccess={(message) => {
          setRenewSale(null)
          reload()
          setFeedback({ tone: 'success', message })
        }}
      />

      {operationTarget && (
        <RentalOperationModal
          session={session}
          company={company}
          sale={operationTarget.sale}
          mode={operationTarget.mode}
          detailedRequired={detailedInspectionRequired}
          onClose={() => setOperationTarget(null)}
          onCompleted={() => {
            setOperationTarget(null)
            reload()
            setFeedback({
              tone: 'success',
              message: operationTarget.mode === 'pickup' ? 'Entrega registrada com sucesso.' : 'Devolução registrada com sucesso.',
            })
          }}
        />
      )}

      {feedback && (
        <div
          className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg ${
            feedback.tone === 'success' ? 'bg-[var(--green-600)]' : 'bg-[var(--red-500)]'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  )
}
