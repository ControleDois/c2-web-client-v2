import type { SendTimeline, SignatureEvidence } from './supportContracts'
import { apiGet, apiPost, apiPut, apiDelete, ApiError } from './api'

export const FUEL_LEVEL_OPTIONS = ['Vazio', 'Reserva', '1/4', '1/2', '3/4', 'Cheio']

export interface SalePerson {
  id: string
  name: string
  document?: string | null
}

export interface SaleVehicleRef {
  id: string
  brand?: string | null
  model?: string | null
  license_plate?: string | null
}

export interface VehicleRentalContractRecord {
  id: string
  saleId?: string
  vehicleId?: string
  renterPeopleId?: string
  ownerPeopleId?: string | null
  driverPeopleId?: string | null
  rentalTypeId?: string | null
  vehicleOwnerType: number
  startDate?: string | null
  endDate?: string | null
  startTime?: string | null
  endTime?: string | null
  billingDay?: number | null
  rentalFrequency: string
  monthlyValue: number
  securityDeposit?: number | null
  purchaseOption: boolean
  installmentCount?: number | null
  vehicleTotalValue?: number | null
  status: number
  notes?: string | null
  pickupDate?: string | null
  pickupOdometer?: number | null
  pickupFuelLevel?: string | null
  pickupLocation?: string | null
  pickupInspectionId?: string | null
  returnDate?: string | null
  returnOdometer?: number | null
  returnFuelLevel?: string | null
  returnLocation?: string | null
  returnInspectionId?: string | null
  renter?: SalePerson | null
  owner?: SalePerson | null
  driver?: SalePerson | null
  vehicle?: SaleVehicleRef | null
  // Só vem preenchido na resposta de updateVehicleRentalOperation quando a
  // devolução registrada é antes do fim contratado e ainda existem parcelas
  // pendentes de dias que não vão mais acontecer.
  earlyReturn?: {
    contractedEndDate: string
    actualReturnDate: string
    pendingBillsCount: number
    pendingBillsTotal: number
  } | null
  // Devolução depois do fim contratado: o servidor estende o aluguel até a
  // devolução e grava o que o operador decidiu sobre os períodos a mais.
  lateReturn?: {
    mode: LateReturnMode
    contractedEndDate: string
    actualReturnDate: string
    extraPeriods: number
    extraTotal: number
    waivedTotal: number
  } | null
}

export type LateReturnMode = 'charge' | 'paid' | 'waive'

// Devolução em atraso ainda sem decisão: o servidor recusa a devolução (422
// late_return_decision_required) e manda quanto passou do contratado.
export interface LateReturnPreview {
  contractedEndDate: string
  actualReturnDate: string
  frequency: string
  extraPeriods: number
  dueDates: string[]
  rate: number
  extraTotal: number
}

export interface LateReturnDecision {
  mode: LateReturnMode
  reason?: string
  amountPerPeriod?: number
  formPayment?: number
  bankAccountId?: string
}

export function lateReturnPending(err: unknown): LateReturnPreview | null {
  if (!(err instanceof ApiError) || err.status !== 422) return null
  const body = err.body as { code?: string; lateReturn?: LateReturnPreview } | undefined
  return body?.code === 'late_return_decision_required' && body.lateReturn ? body.lateReturn : null
}

export interface VehicleSaleContractRecord {
  id: string
  saleId?: string
  vehicleId?: string
  buyerPeopleId?: string
  witnessOnePeopleId?: string | null
  witnessTwoPeopleId?: string | null
  guarantorPeopleId?: string | null
  saleValue: number
  downPayment?: number | null
  installmentValue?: number | null
  firstDueDate?: string | null
  installmentCount?: number | null
  notes?: string | null
  deliveryDate?: string | null
  deliveryOdometer?: number | null
  deliveryFuelLevel?: string | null
  deliveryLocation?: string | null
  vehicleInspectionId?: string | null
  status: number
  buyer?: SalePerson | null
  witnessOne?: SalePerson | null
  witnessTwo?: SalePerson | null
  guarantor?: SalePerson | null
  vehicle?: SaleVehicleRef | null
}

export interface SaleRecord {
  id: string
  // Preenchido quando a venda foi cancelada.
  deleted_at?: string | null
  code?: number
  internal_code?: number | null
  status: number
  role: number
  operationType?: string | null
  date_sale?: string | null
  amount?: number | null
  payment_terms?: number | null
  net_total?: number | null
  note?: string | null
  people?: SalePerson | null
  people_id?: string
  vehicle?: SaleVehicleRef | null
  vehicle_id?: string
  user?: SalePerson | null
  user_id?: string
  category_id?: string | null
  bills?: SaleBillRef[] | null
  products?: SaleProductRecord[] | null
  discount?: number | string | null
  discount_type?: number | null
  shipping?: number | string | null
  consumer_document?: string | null
  vehicleRentalContract?: VehicleRentalContractRecord | null
  vehicleSaleContract?: VehicleSaleContractRecord | null
  created_at?: string
  autentique_id?: string | null
  autentique_public_id?: string | null
  autentique_short_link?: string | null
  // has_next_period: aluguel que já foi renovado (existe período seguinte do mesmo veículo e cliente)
  // contract_link: link de assinatura do último contrato do aluguel (null = o último envio foi só o PDF)
  meta?: {
    contract_sent?: boolean
    contract_signed?: boolean
    has_next_period?: boolean
    contract_link?: string | null
  }
}

export interface SaleProductRecord {
  id: string
  product_id?: string | null
  description?: string | null
  amount?: number | string | null
  cost_value?: number | string | null
  discount?: number | string | null
  subtotal?: number | string | null
  total?: number | string | null
  product?: { id: string; name: string; unit?: string | null } | null
}

export interface SaleBillRef {
  id: string
  form_payment?: number | null
  installment_number?: number | null
  date_due?: string | null
  date_received?: string | null
  amount?: number | null
  principal_amount?: number | null
  interest_amount?: number | null
  status?: number
}

export interface VehicleRentalContractPayload {
  vehicleId?: string
  renterPeopleId?: string
  ownerPeopleId?: string
  driverPeopleId?: string
  rentalTypeId?: string
  vehicleOwnerType?: number
  startDate?: string
  endDate?: string
  startTime?: string
  endTime?: string
  billingDay?: number
  rentalFrequency?: string
  monthlyValue?: number
  securityDeposit?: number
  purchaseOption?: boolean
  installmentCount?: number
  vehicleTotalValue?: number
  notes?: string
  pickupOdometer?: number
}

export interface VehicleSaleContractPayload {
  vehicleId?: string
  buyerPeopleId?: string
  witnessOnePeopleId?: string
  witnessTwoPeopleId?: string
  guarantorPeopleId?: string
  saleValue?: number
  downPayment?: number
  installmentValue?: number
  firstDueDate?: string
  installmentCount?: number
  notes?: string
}

export interface SaleProductPayload {
  product_id: string
  description: string
  amount: number
  cost_value: number
  discount: number
  subtotal: number
  total: number
}

export interface SalePlotPayload {
  portion: number
  form_payment: number
  date_due: string
  amount: number
  bill_value?: number
  principal_amount?: number
  interest_amount?: number
  status?: number
  note?: string
}

export interface SalePayload {
  companyId: string
  peopleId: string
  vehicleId?: string
  userId: string
  categoryId?: string
  bankAccountId?: string
  role: number
  status: number
  date_sale?: string
  amount?: number
  payment_terms?: number
  net_total?: number
  discount_type?: number
  discount?: number
  shipping?: number
  note?: string
  internal_code?: number
  products?: SaleProductPayload[]
  vehicleRentalContract?: VehicleRentalContractPayload
  vehicleSaleContract?: VehicleSaleContractPayload
  plots?: SalePlotPayload[]
  // Preenchido só pelo fluxo de "Renovar aluguel": deixa o backend não
  // barrar o veículo por conta do contrato original, que ainda não foi
  // devolvido mas está sendo continuado, não duplicado.
  renewingFromSaleId?: string
}

export interface VehicleRentalOperationPayload {
  pickupDate?: string
  pickupOdometer?: number
  pickupFuelLevel?: string
  pickupLocation?: string
  pickupInspectionId?: string
  returnDate?: string
  returnOdometer?: number
  returnFuelLevel?: string
  returnLocation?: string
  returnInspectionId?: string
  status: number
  notes?: string
  lateReturnDecision?: LateReturnDecision
}

export interface VehicleSaleOperationPayload {
  deliveryDate?: string
  deliveryOdometer?: number
  deliveryFuelLevel?: string
  deliveryLocation?: string
  vehicleInspectionId?: string
  status: number
  notes?: string
}

interface Paginated<T> {
  data: T[]
  meta?: {
    total: number
    per_page: number
    current_page: number
    last_page: number
  }
}

export const RENTAL_FREQUENCY_LABELS: Record<string, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  monthly: 'Mensal',
}

export const VEHICLE_OWNER_TYPE_LABELS: Record<number, string> = {
  0: 'Veículo da empresa',
  1: 'Veículo de terceiro',
}

export const VEHICLE_RENTAL_STATUS_LABELS: Record<number, string> = {
  0: 'Pendente',
  1: 'Retirado',
  2: 'Devolvido',
}

export const VEHICLE_SALE_STATUS_LABELS: Record<number, string> = {
  0: 'Pendente',
  1: 'Entregue',
}

export interface SalesSummaryBucket {
  count: number
  total: number
}

export interface SalesSummary {
  sales: SalesSummaryBucket
  budgets: SalesSummaryBucket
  canceled: SalesSummaryBucket
  total: SalesSummaryBucket
  // vendas (não canceladas) por forma de pagamento
  payments?: { form_payment: number; label: string; count: number; total: number }[]
}

// Totais dos painéis da lista de vendas (mesmos filtros da lista, sem a situação).
export function fetchSalesSummary(
  token: string,
  companyId: string,
  options: { search?: string; role?: number; dateStart?: string; dateEnd?: string } = {}
) {
  return apiGet<SalesSummary>(
    '/sale-summary',
    {
      companyId,
      search: options.search,
      role: options.role !== undefined ? String(options.role) : undefined,
      dateStart: options.dateStart,
      dateEnd: options.dateEnd,
    },
    token
  )
}

export function fetchSales(
  token: string,
  companyId: string,
  options: {
    search?: string
    page?: number
    limit?: number
    vehicleId?: string
    withBills?: boolean
    withContractFlags?: boolean
    // Situação: um número ou vários separados por vírgula (3 = venda; 0,1,2 = orçamentos).
    status?: string
    role?: number
    dateStart?: string
    dateEnd?: string
    // forma de pagamento (form_payment das parcelas)
    formPayment?: number
    // 'rental' pula os preloads de venda de veículo/expedição/NFe no
    // backend (não usados nas telas de Locação) - deixa a listagem bem
    // mais rápida em empresas com muitas vendas. Só usar em telas que
    // realmente não precisam desses dados.
    scope?: 'rental'
  } = {}
) {
  return apiGet<Paginated<SaleRecord>>(
    '/sale',
    {
      companyId,
      search: options.search,
      page: options.page ? String(options.page) : '1',
      limit: options.limit ? String(options.limit) : '5000',
      vehicleId: options.vehicleId,
      withBills: options.withBills ? 'true' : undefined,
      withContractFlags: options.withContractFlags ? 'true' : undefined,
      scope: options.scope,
      status: options.status,
      role: options.role !== undefined ? String(options.role) : undefined,
      dateStart: options.dateStart,
      dateEnd: options.dateEnd,
      formPayment: options.formPayment !== undefined ? String(options.formPayment) : undefined,
    },
    token
  )
}

export function fetchSale(token: string, id: string) {
  return apiGet<SaleRecord>(`/sale/${id}`, {}, token)
}

export function createSale(token: string, payload: SalePayload) {
  return apiPost<SaleRecord>('/sale', payload, token)
}

export function updateSale(token: string, id: string, payload: SalePayload) {
  return apiPut<SaleRecord>(`/sale/${id}`, payload, token)
}

export function deleteSale(token: string, id: string) {
  return apiDelete<void>(`/sale/${id}`, token)
}

export function printLoanContract(token: string, id: string) {
  return apiPost<{ url: string; html: string | null; signed?: boolean }>(`/loan-contract/print/${id}`, {}, token)
}

export function printSaleContract(token: string, id: string) {
  return apiPost<{ url: string; html: string | null; signed?: boolean }>(`/sale/print-contract/${id}`, {}, token)
}

export function printSaleQuitacao(token: string, id: string) {
  return apiPost<{ url: string; html: string }>(`/sale/print-quitacao/${id}`, {}, token)
}

export function getContractLink(sale: SaleRecord): string {
  if (sale.meta?.contract_link !== undefined) return sale.meta.contract_link || ''
  return sale.autentique_short_link || ''
}

export function sendSaleContract(
  token: string,
  id: string,
  payload: { contractTemplateId: string; whatsappId?: string; useAutentique?: boolean }
) {
  return apiPost<{
    fileUrl: string
    contractLink: string
    hasSignatureLink?: boolean
    linkMissingReason?: string | null
    whatsappQueued: boolean
    whatsappError: string | null
  }>(`/sale/send-contract/${id}`, payload, token)
}

export function sendSaleContractLink(token: string, id: string, whatsappId: string) {
  return apiPost<{ message: string; whatsappQueued: boolean }>(`/sale/send-contract-link/${id}`, { whatsappId }, token)
}

export function updateVehicleRentalOperation(token: string, id: string, payload: VehicleRentalOperationPayload) {
  return apiPut<VehicleRentalContractRecord>(`/sale/${id}/vehicle-rental-operation`, payload, token)
}

// Cancela as parcelas pendentes referentes a dias após a devolução - só
// deve ser chamado depois que o usuário confirma o aviso de devolução
// antecipada (ver VehicleRentalContractRecord.earlyReturn).
export function recalculateRentalBills(token: string, saleId: string) {
  return apiPost<{ message: string; cancelled_count: number; cancelled_total: number }>(
    `/sale/${saleId}/recalculate-rental-bills`,
    {},
    token
  )
}

export function updateVehicleSaleOperation(token: string, id: string, payload: VehicleSaleOperationPayload) {
  return apiPut<VehicleSaleContractRecord>(`/sale/${id}/vehicle-sale-operation`, payload, token)
}

export function sendLoanContract(
  token: string,
  id: string,
  payload: { contractTemplateId?: string; whatsappId?: string }
) {
  return apiPost<{
    fileUrl: string
    contractLink: string
    whatsappQueued: boolean
    whatsappError: string | null
  }>(`/loan-contract/send/${id}`, payload, token)
}

export function sendLoanContractLink(token: string, id: string, whatsappId: string) {
  return apiPost<{ message: string; whatsappQueued: boolean }>(`/loan-contract/send-link/${id}`, { whatsappId }, token)
}

export function fetchLoanSendTimeline(token: string, id: string) {
  return apiGet<SendTimeline>(`/loan-contract/${id}/send-timeline`, {}, token)
}

export function fetchLoanSignatureEvidence(token: string, id: string) {
  return apiGet<{ signature: SignatureEvidence | null }>(`/loan-contract/${id}/signature-evidence`, {}, token)
}

// Situações da venda normal (balcão, delivery, mesa e as feitas no painel).
export const SALE_STATUS_LABELS: Record<number, string> = {
  0: 'Em orçamento',
  1: 'Orçamento aceito',
  2: 'Orçamento recusado',
  3: 'Venda',
  4: 'Contrato',
}
