import { apiGet, apiPutForm, apiPost } from './api'

export interface ProtectionTrackerUser {
  id?: string
  user_id: string
  name: string
  phone?: string
  email?: string
}

export interface BillingWhatsappRule {
  type: 'before' | 'overdue'
  days: number
  active: boolean
}

export interface ShopOpeningHour {
  weekday: number
  enabled: boolean
  opens: string
  closes: string
}

// A API devolve a loja em snake_case (o modelo Shop não usa a serialização
// camelCase); as chaves camelCase ficam só como reserva.
export interface ShopRecord {
  id: string
  link_url?: string | null
  banner_url?: string | null
  color_default?: string | null
  is_active?: boolean
  accepting_orders?: boolean
  require_phone_code?: boolean
  delivery_fee?: number | string | null
  minimum_order_value?: number | string | null
  delivery_radius_km?: number | string | null
  estimated_delivery_minutes?: number | null
  opening_hours?: ShopOpeningHour[] | null
  categories?: { id: string; name: string }[]
  linkUrl?: string | null
  bannerUrl?: string | null
  colorDefault?: string | null
  isActive?: boolean
  acceptingOrders?: boolean
  requirePhoneCode?: boolean
  deliveryFee?: number | string | null
  minimumOrderValue?: number | string | null
  deliveryRadiusKm?: number | string | null
  estimatedDeliveryMinutes?: number | null
  openingHours?: ShopOpeningHour[] | null
}

export interface ConfigRecord {
  id: string
  companyId: string
  // Crediário do PDV ativo: mostra o limite de crédito no cadastro de pessoas
  credit_sale_enabled?: boolean

  // Token de acesso à API por empresa (gerado automaticamente, somente
  // leitura) - usado por integrações externas (ex: siace-erp) pra
  // autenticar sem depender de login de usuário.
  token?: string

  // Conf. de Venda
  sale_people_default_id?: string | null
  sale_category_default_id?: string | null
  sale_bank_account_default_id?: string | null
  sale_people_default?: { id: string; name: string } | null
  sale_category_default?: { id: string; name: string } | null
  sale_bank_account_default?: { id: string; name: string } | null
  central_box_active?: number | null
  central_box_payment_methods?: string | null

  // Vistorias
  vehicle_inspection_detailed_required?: boolean
  vehicle_inspection_checklist_enabled?: boolean
  vehicle_inspection_checklist_items?: string[] | null

  // Gestão de Compras
  purchase_management_enabled?: boolean
  // Notas de entrada pelo QR Code da NFC-e de compra
  purchase_notes_enabled?: boolean
  // Controle de validade de produtos abertos (etiquetas) e tamanho da etiqueta em mm
  shelf_life_enabled?: boolean
  shelf_label_width_mm?: number
  shelf_label_height_mm?: number

  // Fiscal / NFe (Focus NFe)
  nfe_module_enabled?: boolean
  // 'focus' (padrão, Focus NFe) ou 'delphi' (servidor próprio — único que
  // permite prévia de DANFE sem transmitir pra SEFAZ).
  nfe_provider?: string | null
  focus_nfe_token_homologacao?: string | null
  focus_nfe_token_producao?: string | null
  focus_nfe_api_homologacao?: string | null
  focus_nfe_api_producao?: string | null
  nfe_ambiente?: number | null
  nfe_serie?: number | null
  nfe_numero?: number | null
  nfe_homologacao_serie?: number | null
  nfe_homologacao_numero?: number | null
  nfe_nature_operation_id?: string | null
  // Relação carregada no GET /config (preload 'natureOperation' no Config model).
  // Lucid só converte @column pra snake_case — relations (@belongsTo) mantêm o
  // nome literal da propriedade, por isso essa chave fica em camelCase mesmo
  // com o resto da resposta em snake_case (confirmado direto na API).
  natureOperation?: { id: string; description: string } | null

  // Fiscal / NFS-e - usa o mesmo provedor e credenciais Focus NFe do NFe
  // acima quando o módulo de NFe também está ativo (focus_nfe_token_*/
  // focus_nfe_api_* são compartilhados entre os dois).
  nfse_module_enabled?: boolean
  nfse_provider?: string | null
  nfse_ambiente?: number | null
  nfse_serie?: number | null
  nfse_numero?: number | null
  nfse_homologacao_serie?: number | null
  nfse_homologacao_numero?: number | null
  nfse_codigo_tributacao_nacional?: string | null
  nfse_codigo_tributacao_municipal?: string | null
  nfse_aliquota_iss?: number | null

  // NFC-e - usa o mesmo provedor e credenciais (Focus/servidor próprio) do
  // módulo de NFe, mas com série/numeração/CSC próprios. Ambiente: 0 =
  // produção, 1 = homologação (igual ao NFe). A natureza de operação vem em
  // "nfce_nature_operation" (relation, nome literal) e no corpo do PUT vai
  // como "nfceNatureOperationId".
  nfce_ambiente?: number | null
  nfce_serie?: number | null
  nfce_numero?: number | null
  nfce_homologacao_serie?: number | null
  nfce_homologacao_numero?: number | null
  nfce_id_token?: number | null
  nfce_csc_homologacao?: string | null
  nfce_csc_producao?: string | null
  nfce_nature_operation_id?: string | null
  nfce_nature_operation?: { id: string; description: string } | null

  // Cobranças — regras genéricas de multa/juros/desconto (movidas da aba Vendas)
  multa_modalidade?: number | null
  multa_valor?: number | null
  juros_modalidade?: number | null
  juros_valor?: number | null
  desconto_valor?: number | null
  desconto_dias_antecipacao?: number | null

  // Proteção Veicular
  protection_cancel_tracker_task_enabled?: boolean
  protection_cancel_tracker_task_board_id?: string | null
  protection_cancel_tracker_task_due_days?: number | null
  protection_cancel_tracker_task_send_whatsapp?: boolean
  protection_cancel_tracker_task_whatsapp_id?: string | null
  protection_cancel_tracker_task_users?: ProtectionTrackerUser[] | null
  protection_cancel_tracker_task_message?: string | null
  protection_cancel_tracker_task_board?: { id: string; title: string } | null
  protection_cancel_tracker_task_whatsapp?: { id: string; name: string } | null

  // Assinatura Digital
  autentique_api_url?: string | null
  autentique_api_token?: string | null
  autentique_folder_id?: string | null
  autentique_pdf_converter_url?: string | null
  autentique_webhook_secret?: string | null
  // Deprecado - chegou a ser usado pra adicionar a empresa como 2º
  // assinante vivo no Autentique, mas isso gerava e-mail de aceite pra
  // quem só queria carimbar. Ver autentique_signer_signature_url.
  autentique_signer_email?: string | null
  // URL (S3) da imagem da assinatura da empresa - carimbada direto no PDF
  // do contrato (posição definida em cada Modelo de Contrato), sem passar
  // por assinante nenhum no Autentique.
  autentique_signer_signature_url?: string | null

  // Assinatura digital própria (alternativa ao Autentique) - link público,
  // selfie + rubrica desenhada, confirmado por código via e-mail/WhatsApp.
  signature_native_enabled?: boolean
  signature_allow_email?: boolean
  signature_allow_whatsapp?: boolean
  signature_require_code?: boolean
  signature_require_selfie?: boolean
  signature_whatsapp_id?: string | null
  signature_whatsapp?: { id: string; name: string } | null

  // Banco Cora
  cora_enabled?: boolean
  cora_client_id?: string | null
  cora_environment?: 'production' | 'stage' | null
  // direct = integração direta (certificado); partner = conta conectada pelo login da Cora
  cora_auth_mode?: 'direct' | 'partner' | null
  cora_partner_client_id?: string | null
  cora_partner_client_secret?: string | null
  cora_partner_test_client_id?: string | null
  cora_partner_test_client_secret?: string | null
  cora_partner_use_test?: boolean | null
  cora_partner_connected?: boolean
  cora_partner_connected_at?: string | null
  cora_cert_file_name?: string | null
  cora_key_file_name?: string | null
  cora_fine_rate?: number | null
  cora_interest_rate?: number | null
  cora_discount_type?: 'FIXED' | 'PERCENT' | '' | null
  cora_discount_value?: number | null
  cora_include_pix?: boolean
  cora_webhook_token?: string | null
  cora_webhook_endpoint_id?: string | null

  // Sicredi Pix
  sicredi_chave_pix?: string | null
  // Escopos pedidos no token OAuth (ex: "cob.write+cob.read+webhook.read+
  // webhook.write") - configurável por empresa porque o Sicredi rejeita o
  // token inteiro se algum escopo pedido não estiver liberado pra
  // aplicação, e cada cliente pode ter permissões diferentes liberadas.
  sicredi_escopos?: string | null
  sicredi_client_id?: string | null
  sicredi_client_secret?: string | null
  sicredi_cert_file_name?: string | null
  sicredi_key_file_name?: string | null
  sicredi_pix_validade_apos_vencimento?: number | null
  sicredi_pix_multa_modalidade?: number | null
  sicredi_pix_multa_valor?: number | null
  sicredi_pix_juros_modalidade?: number | null
  sicredi_pix_juros_valor?: number | null
  sicredi_pix_desconto_valor?: number | null
  sicredi_pix_desconto_dias_antecipacao?: number | null

  // Sicredi Boleto
  sicredi_boleto_username?: string | null
  sicredi_boleto_x_api_key?: string | null
  sicredi_boleto_password?: string | null
  sicredi_boleto_cooperativa?: string | null
  sicredi_boleto_posto?: string | null
  sicredi_boleto_codigo_beneficiario?: string | null
  sicredi_boleto_tipo_cobranca?: string | null
  sicredi_boleto_especie_documento?: string | null
  sicredi_boleto_negativar_protesto?: string | null
  sicredi_boleto_dias_protesto_auto?: number | null
  sicredi_boleto_dias_negativacao_auto?: number | null
  sicredi_boleto_validade_apos_vencimento?: number | null
  sicredi_boleto_tipo_juros?: string | null
  sicredi_boleto_juros?: number | null
  sicredi_boleto_tipo_juros_percentual?: string | null
  sicredi_boleto_tipo_multa?: string | null
  sicredi_boleto_multa?: number | null
  sicredi_boleto_tipo_desconto?: string | null
  sicredi_boleto_valor_desconto1?: number | null
  sicredi_boleto_dias_desconto1?: number | null
  sicredi_boleto_valor_desconto2?: number | null
  sicredi_boleto_dias_desconto2?: number | null
  sicredi_boleto_valor_desconto3?: number | null
  sicredi_boleto_dias_desconto3?: number | null
  sicredi_boleto_informativo1?: string | null
  sicredi_boleto_informativo2?: string | null
  sicredi_boleto_informativo3?: string | null
  sicredi_boleto_informativo4?: string | null
  sicredi_boleto_informativo5?: string | null
  sicredi_boleto_mensagem1?: string | null
  sicredi_boleto_mensagem2?: string | null
  sicredi_boleto_mensagem3?: string | null
  sicredi_boleto_mensagem4?: string | null

  // Cobranças
  billing_whatsapp_enabled?: boolean
  billing_whatsapp_ai_mode?: boolean
  billing_auto_generate_pix?: boolean
  billing_whatsapp_start_time?: string | null
  billing_whatsapp_min_interval_minutes?: number | null
  billing_whatsapp_max_interval_minutes?: number | null
  billing_whatsapp_customer_area_url?: string | null
  billing_whatsapp_rules?: BillingWhatsappRule[] | null
  billing_whatsapp_message_before?: string | null
  billing_whatsapp_message_overdue?: string | null

  // Empréstimo
  loan_points_per_payoff?: number | null

  // iFood — app centralizado da Controle Dois, só preenchido na config da
  // empresa matriz (visível só nela, na aba Integrações · APIs)
  ifood_client_id?: string | null
  ifood_client_secret?: string | null
  ifood_webhook_enabled?: boolean | null
  ifood_test_client_id?: string | null
  ifood_test_client_secret?: string | null
  ifood_use_test?: boolean | null

  // 99Food — aplicativo único da Controle Dois, só na config da empresa matriz
  nnfood_app_id?: string | null
  nnfood_app_secret?: string | null
  nnfood_test_app_id?: string | null
  nnfood_test_app_secret?: string | null
  nnfood_use_test?: boolean | null
  nnfood_webhook_enabled?: boolean | null

  // Controle de Ponto - disponível pra qualquer nicho
  time_clock_enabled?: boolean
  // Verba de alimentação em viagem (app do colaborador + aprovação do financeiro)
  meal_allowance_enabled?: boolean
  meal_allowance_daily_value?: number | string
  time_clock_default_work_days?: string
  time_clock_default_start_time?: string
  time_clock_default_end_time?: string
  time_clock_default_lunch_break_minutes?: number
  time_clock_default_tolerance_minutes?: number
  time_clock_overtime_percent?: number
  time_clock_absence_discount_enabled?: boolean
  time_clock_hours_month_divisor?: number
  time_clock_auto_checkout_hours?: number | null

  // Loja Online (leitura — vem via preload company.shop no GET /config)
  company?: { system_type?: number; shop?: ShopRecord | null; terminals?: CompanyTerminalRecord[] } | null
}

// Terminal (PDV) - o operador escolhe um desses ao entrar no PDV. Espelha
// 1:1 as colunas de company_terminals (campos NF-e/NFC-e/impressora/
// certificado/balança/TEF são do sistema desktop legado - continuam
// existindo aqui pra edição centralizada, mesmo que o PDV web hoje só use
// name/active/api_url).
export interface CompanyTerminalRecord {
  id: string
  code?: number
  name?: string | null
  active?: boolean

  api_url?: string | null
  path_server?: string | null

  nfeNatureOperationId?: string | null
  natureOperation?: { id: string; description: string } | null
  nfe_active?: number
  nfe_serie?: number
  nfe_numero?: number
  nfe_ambiente?: number
  nfe_nome_impressora?: string | null

  nfce_active?: number
  nfce_serie?: number
  nfce_numero?: number
  nfce_ambiente?: number
  nfce_id_token?: number | null
  nfce_csc?: string | null
  nfce_nome_impressora?: string | null
  nfce_impressora_largura_bonina?: number

  printer_path?: string | null
  // Impressão direta: impressoras cadastradas em Impressoras usadas por este terminal.
  // Sem impressora, o PDV mostra o preview em vez de imprimir.
  receipt_printer_id?: string | null
  nfce_printer_id?: string | null
  certificate_path?: string | null
  certificate_password?: string | null

  balance_model?: number
  balance_hand_shake?: number
  balance_parity?: number
  balance_stop?: number
  balance_data?: number
  balance_baud?: number
  balance_path?: string | null

  tef_cnpj?: string | null
  tef_ponto_captura?: number | null
  tef_paygo_modelo?: number
  tef_paygo_transacao_pendente?: number
  tef_paygo_transacao_inicializacao?: number
  tef_paygo_auto_atendimento?: boolean
  tef_paygo_imprime_via_cliente_reduzida?: boolean
  tef_paygo_confirma_transacao_autonomamente?: boolean
  tef_paygo_suporta_desconto?: boolean
  tef_paygo_suporta_saque?: boolean
  tef_paygo_exibicao_qrcode?: number
  tef_paygo_posprinter_modelo?: number
  tef_paygo_posprinter_pagina_de_codigo?: number
  tef_paygo_posprinter_porta?: string | null
  tef_paygo_posprinter_colunas?: number
  tef_paygo_posprinter_linhas?: number
  tef_paygo_posprinter_espaco?: number
}

// Mesmos campos do record, em payload de escrita (sem `code`/`natureOperation`
// que são só leitura; `id` fica opcional - ausente = terminal novo).
export type CompanyTerminalPayload = Omit<CompanyTerminalRecord, 'code' | 'natureOperation' | 'id'> & {
  id?: string
  name: string
  active: boolean
}

export interface ShopPayload {
  link_url: string
  color_default?: string
  is_active?: boolean
  accepting_orders?: boolean
  // cardápio pede o código do WhatsApp para o cliente entrar
  require_phone_code?: boolean
  delivery_fee?: number
  minimum_order_value?: number
  delivery_radius_km?: number
  estimated_delivery_minutes?: number
  opening_hours?: ShopOpeningHour[]
  categories?: string[]
  banner_url?: string
  banner_file?: File
}

function numberOrUndefined(value: number | string | null | undefined): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function shopPayloadFromRecord(shop: ShopRecord): ShopPayload {
  return {
    link_url: shop.link_url ?? shop.linkUrl ?? '',
    color_default: shop.color_default ?? shop.colorDefault ?? undefined,
    is_active: shop.is_active ?? shop.isActive ?? false,
    accepting_orders: shop.accepting_orders ?? shop.acceptingOrders ?? true,
    require_phone_code: shop.require_phone_code ?? shop.requirePhoneCode ?? true,
    delivery_fee: numberOrUndefined(shop.delivery_fee ?? shop.deliveryFee),
    minimum_order_value: numberOrUndefined(shop.minimum_order_value ?? shop.minimumOrderValue),
    delivery_radius_km: numberOrUndefined(shop.delivery_radius_km ?? shop.deliveryRadiusKm),
    estimated_delivery_minutes: numberOrUndefined(shop.estimated_delivery_minutes ?? shop.estimatedDeliveryMinutes),
    opening_hours: shop.opening_hours ?? shop.openingHours ?? undefined,
    categories: shop.categories?.map((category) => category.name),
    banner_url: shop.banner_url ?? shop.bannerUrl ?? undefined,
  }
}

export interface ConfigPayload {
  companyId: string

  sale_people_default_id?: string
  sale_category_default_id?: string
  sale_bank_account_default_id?: string
  central_box_active?: number
  central_box_payment_methods?: number[]

  // Terminais (PDV) - lista completa substitui a atual (o backend
  // deleta os que sumirem e faz upsert pelo id dos que ficarem).
  terminals?: CompanyTerminalPayload[]

  vehicle_inspection_detailed_required?: boolean
  vehicle_inspection_checklist_enabled?: boolean
  vehicle_inspection_checklist_items?: string[] | null

  purchase_management_enabled?: boolean
  // Notas de entrada pelo QR Code da NFC-e de compra
  purchase_notes_enabled?: boolean
  // Controle de validade de produtos abertos (etiquetas) e tamanho da etiqueta em mm
  shelf_life_enabled?: boolean
  shelf_label_width_mm?: number
  shelf_label_height_mm?: number

  // Fiscal / NFe (Focus NFe) — atenção: o validator do backend espera
  // "nfeNatureOperationId" em camelCase aqui (corpo da requisição), mas o
  // GET devolve "nfe_nature_operation_id" em ConfigRecord (serialização
  // padrão do Lucid) — são chaves diferentes de propósito.
  nfe_module_enabled?: boolean
  nfe_provider?: string
  focus_nfe_token_homologacao?: string
  focus_nfe_token_producao?: string
  focus_nfe_api_homologacao?: string
  focus_nfe_api_producao?: string
  nfe_ambiente?: number
  nfe_serie?: number
  nfe_numero?: number
  nfe_homologacao_serie?: number
  nfe_homologacao_numero?: number
  nfeNatureOperationId?: string

  nfce_ambiente?: number
  nfce_serie?: number
  nfce_numero?: number
  nfce_homologacao_serie?: number
  nfce_homologacao_numero?: number
  nfce_id_token?: number
  nfce_csc_homologacao?: string
  nfce_csc_producao?: string
  nfceNatureOperationId?: string

  nfse_module_enabled?: boolean
  nfse_provider?: string
  nfse_ambiente?: number
  nfse_serie?: number
  nfse_numero?: number
  nfse_homologacao_serie?: number
  nfse_homologacao_numero?: number
  nfse_codigo_tributacao_nacional?: string | null
  nfse_codigo_tributacao_municipal?: string | null
  nfse_aliquota_iss?: number | null

  multa_modalidade?: number
  multa_valor?: number
  juros_modalidade?: number
  juros_valor?: number
  desconto_valor?: number
  desconto_dias_antecipacao?: number

  protection_cancel_tracker_task_enabled?: boolean
  protection_cancel_tracker_task_board_id?: string
  protection_cancel_tracker_task_due_days?: number
  protection_cancel_tracker_task_send_whatsapp?: boolean
  protection_cancel_tracker_task_whatsapp_id?: string
  protection_cancel_tracker_task_users?: ProtectionTrackerUser[]
  protection_cancel_tracker_task_message?: string

  autentique_api_url?: string
  autentique_api_token?: string
  autentique_folder_id?: string
  autentique_pdf_converter_url?: string
  autentique_webhook_secret?: string
  autentique_signer_email?: string
  // '' explícito remove a assinatura salva; undefined mantém a atual.
  autentique_signer_signature_url?: string
  autentique_signature_file?: File

  signature_native_enabled?: boolean
  signature_allow_email?: boolean
  signature_allow_whatsapp?: boolean
  signature_require_code?: boolean
  signature_require_selfie?: boolean
  signature_whatsapp_id?: string

  cora_enabled?: boolean
  cora_client_id?: string
  cora_environment?: 'production' | 'stage'
  cora_auth_mode?: 'direct' | 'partner'
  cora_partner_client_id?: string
  cora_partner_client_secret?: string
  cora_partner_test_client_id?: string
  cora_partner_test_client_secret?: string
  cora_partner_use_test?: boolean
  cora_fine_rate?: number
  cora_interest_rate?: number
  cora_discount_type?: 'FIXED' | 'PERCENT' | ''
  cora_discount_value?: number
  cora_include_pix?: boolean

  sicredi_chave_pix?: string
  sicredi_escopos?: string
  sicredi_client_id?: string
  sicredi_client_secret?: string
  sicredi_pix_validade_apos_vencimento?: number
  sicredi_pix_multa_modalidade?: number
  sicredi_pix_multa_valor?: number
  sicredi_pix_juros_modalidade?: number
  sicredi_pix_juros_valor?: number
  sicredi_pix_desconto_valor?: number
  sicredi_pix_desconto_dias_antecipacao?: number

  sicredi_boleto_username?: string
  sicredi_boleto_x_api_key?: string
  sicredi_boleto_password?: string
  sicredi_boleto_cooperativa?: string
  sicredi_boleto_posto?: string
  sicredi_boleto_codigo_beneficiario?: string
  sicredi_boleto_tipo_cobranca?: string
  sicredi_boleto_especie_documento?: string
  sicredi_boleto_negativar_protesto?: string
  sicredi_boleto_dias_protesto_auto?: number
  sicredi_boleto_dias_negativacao_auto?: number
  sicredi_boleto_validade_apos_vencimento?: number
  sicredi_boleto_tipo_juros?: string
  sicredi_boleto_juros?: number
  sicredi_boleto_tipo_juros_percentual?: string
  sicredi_boleto_tipo_multa?: string
  sicredi_boleto_multa?: number
  sicredi_boleto_tipo_desconto?: string
  sicredi_boleto_valor_desconto1?: number
  sicredi_boleto_dias_desconto1?: number
  sicredi_boleto_valor_desconto2?: number
  sicredi_boleto_dias_desconto2?: number
  sicredi_boleto_valor_desconto3?: number
  sicredi_boleto_dias_desconto3?: number
  sicredi_boleto_informativo1?: string
  sicredi_boleto_informativo2?: string
  sicredi_boleto_informativo3?: string
  sicredi_boleto_informativo4?: string
  sicredi_boleto_informativo5?: string
  sicredi_boleto_mensagem1?: string
  sicredi_boleto_mensagem2?: string
  sicredi_boleto_mensagem3?: string
  sicredi_boleto_mensagem4?: string

  billing_whatsapp_enabled?: boolean
  billing_whatsapp_ai_mode?: boolean
  billing_auto_generate_pix?: boolean
  billing_whatsapp_start_time?: string
  billing_whatsapp_min_interval_minutes?: number
  billing_whatsapp_max_interval_minutes?: number
  billing_whatsapp_customer_area_url?: string
  billing_whatsapp_rules?: BillingWhatsappRule[]
  billing_whatsapp_message_before?: string
  billing_whatsapp_message_overdue?: string

  loan_points_per_payoff?: number

  ifood_client_id?: string
  ifood_client_secret?: string
  ifood_webhook_enabled?: boolean
  ifood_test_client_id?: string
  ifood_test_client_secret?: string
  ifood_use_test?: boolean

  nnfood_app_id?: string
  nnfood_app_secret?: string
  nnfood_test_app_id?: string
  nnfood_test_app_secret?: string
  nnfood_use_test?: boolean
  nnfood_webhook_enabled?: boolean

  time_clock_enabled?: boolean
  // Verba de alimentação em viagem (app do colaborador + aprovação do financeiro)
  meal_allowance_enabled?: boolean
  meal_allowance_daily_value?: number | string
  time_clock_default_work_days?: string
  time_clock_default_start_time?: string
  time_clock_default_end_time?: string
  time_clock_default_lunch_break_minutes?: number
  time_clock_default_tolerance_minutes?: number
  time_clock_overtime_percent?: number
  time_clock_absence_discount_enabled?: boolean
  time_clock_hours_month_divisor?: number
  time_clock_auto_checkout_hours?: number | null

  shop?: ShopPayload
  sicredi_cert_file?: File
  sicredi_key_file?: File
  cora_cert_file?: File
  cora_key_file?: File
}

export const SICREDI_BOLETO_TIPO_COBRANCA_OPTIONS: { label: string; value: string }[] = [
  { label: 'Normal', value: 'NORMAL' },
  { label: 'Híbrido', value: 'HIBRIDO' },
]

export const SICREDI_BOLETO_ESPECIE_DOCUMENTO_OPTIONS: { label: string; value: string }[] = [
  { label: 'Duplicata Mercantil Indicação', value: 'DUPLICATA_MERCANTIL_INDICACAO' },
  { label: 'Duplicata Rural', value: 'DUPLICATA_RURAL' },
  { label: 'Nota Promissória', value: 'NOTA_PROMISSORIA' },
  { label: 'Nota Promissória Rural', value: 'NOTA_PROMISSORIA_RURAL' },
  { label: 'Nota de Seguros', value: 'NOTA_SEGUROS' },
  { label: 'Recibo', value: 'RECIBO' },
  { label: 'Letra de Câmbio', value: 'LETRA_CAMBIO' },
  { label: 'Nota de Débito', value: 'NOTA_DEBITO' },
  { label: 'Duplicata de Serviço Indicação', value: 'DUPLICATA_SERVICO_INDICACAO' },
  { label: 'Outros', value: 'OUTROS' },
  { label: 'Boleto Proposta', value: 'BOLETO_PROPOSTA' },
  { label: 'Cartão de Crédito', value: 'CARTAO_CREDITO' },
  { label: 'Boleto Depósito', value: 'BOLETO_DEPOSITO' },
]

export const SICREDI_BOLETO_NEGATIVAR_PROTESTO_OPTIONS: { label: string; value: string }[] = [
  { label: 'Nada fazer', value: '0' },
  { label: 'Negativar', value: '1' },
  { label: 'Protestar', value: '2' },
]

export const SICREDI_BOLETO_TIPO_DESCONTO_OPTIONS: { label: string; value: string }[] = [
  { label: 'R$ (valor fixo)', value: 'VALOR' },
  { label: '% (percentual)', value: 'PERCENTUAL' },
]

export const SICREDI_BOLETO_TIPO_JUROS_PERCENTUAL_OPTIONS: { label: string; value: string }[] = [
  { label: 'Diário', value: 'DIARIO' },
  { label: 'Mensal', value: 'MENSAL' },
]

export const MULTA_MODALIDADE_OPTIONS: { label: string; value: number }[] = [
  { label: 'Valor Fixo (R$)', value: 1 },
  { label: 'Percentual (%)', value: 2 },
]

export const JUROS_MODALIDADE_OPTIONS: { label: string; value: number }[] = [
  { label: 'Valor Fixo Diário (R$)', value: 1 },
  { label: 'Percentual Mensal (%)', value: 2 },
  { label: 'Percentual Anual (%)', value: 3 },
]

export function parseCentralBoxPaymentMethods(raw?: string | null): number[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(Number) : []
  } catch {
    return []
  }
}

export function fetchConfig(token: string, companyId: string) {
  return apiGet<ConfigRecord>('/config', { companyId }, token)
}

function appendScalar(form: FormData, key: string, value: unknown) {
  if (value === undefined || value === null || value === '') return
  form.append(key, String(value))
}

function buildConfigForm(payload: ConfigPayload): FormData {
  const form = new FormData()

  const {
    shop,
    sicredi_cert_file: sicrediCertFile,
    sicredi_key_file: sicrediKeyFile,
    cora_cert_file: coraCertFile,
    cora_key_file: coraKeyFile,
    autentique_signature_file: autentiqueSignatureFile,
    ...scalars
  } = payload

  for (const [key, value] of Object.entries(scalars)) {
    if (
      key === 'protection_cancel_tracker_task_users' ||
      key === 'billing_whatsapp_rules' ||
      key === 'central_box_payment_methods' ||
      key === 'terminals' ||
      key === 'vehicle_inspection_checklist_items'
    ) {
      if (value !== undefined) form.append(key, JSON.stringify(value))
      continue
    }
    if (typeof value === 'boolean') {
      form.append(key, value ? '1' : '0')
      continue
    }
    appendScalar(form, key, value)
  }

  if (shop) {
    appendScalar(form, 'shop[link_url]', shop.link_url)
    appendScalar(form, 'shop[color_default]', shop.color_default)
    appendScalar(form, 'shop[banner_url]', shop.banner_url)
    if (shop.is_active !== undefined) form.append('shop[is_active]', shop.is_active ? 'true' : 'false')
    if (shop.accepting_orders !== undefined) {
      form.append('shop[accepting_orders]', shop.accepting_orders ? 'true' : 'false')
    }
    if (shop.require_phone_code !== undefined) {
      form.append('shop[require_phone_code]', shop.require_phone_code ? 'true' : 'false')
    }
    appendScalar(form, 'shop[delivery_fee]', shop.delivery_fee)
    appendScalar(form, 'shop[minimum_order_value]', shop.minimum_order_value)
    appendScalar(form, 'shop[delivery_radius_km]', shop.delivery_radius_km)
    appendScalar(form, 'shop[estimated_delivery_minutes]', shop.estimated_delivery_minutes)
    if (shop.opening_hours) form.append('shop[opening_hours]', JSON.stringify(shop.opening_hours))
    if (shop.categories) form.append('shop[categories]', JSON.stringify(shop.categories))
    if (shop.banner_file) form.append('shop.banner_file', shop.banner_file)
  }

  if (sicrediCertFile) form.append('sicredi_cert_file', sicrediCertFile)
  if (sicrediKeyFile) form.append('sicredi_key_file', sicrediKeyFile)
  if (coraCertFile) form.append('cora_cert_file', coraCertFile)
  if (coraKeyFile) form.append('cora_key_file', coraKeyFile)
  if (autentiqueSignatureFile) form.append('autentique_signature_file', autentiqueSignatureFile)

  return form
}

export function updateConfig(token: string, id: string, payload: ConfigPayload) {
  return apiPutForm<ConfigRecord>(`/config/${id}`, buildConfigForm(payload), token)
}

export interface SicrediWebhookResult {
  idContrato?: string
  url?: string
  webhookUrl?: string
  eventos?: string[]
  nomeResponsavel?: string
  email?: string
  telefone?: string
  [key: string]: unknown
}

export function consultarWebhookPixSicredi(token: string, companyId: string) {
  return apiPost<SicrediWebhookResult>('/config/consultar-webhook-pix-sicredi', { companyId }, token)
}

export function configurarWebhookPixSicredi(token: string, companyId: string, body: Record<string, unknown>) {
  return apiPost<SicrediWebhookResult>('/config/configurar-webhook-pix-sicredi', { companyId, ...body }, token)
}

export function consultarWebhookBoletoSicredi(token: string, companyId: string) {
  return apiPost<SicrediWebhookResult>('/config/consultar-webhook-boleto-sicredi', { companyId }, token)
}

export function criarWebhookBoletoSicredi(token: string, companyId: string, body: Record<string, unknown>) {
  return apiPost<SicrediWebhookResult>('/config/criar-webhook-boleto-sicredi', { companyId, ...body }, token)
}

export function atualizarWebhookBoletoSicredi(
  token: string,
  companyId: string,
  webhookId: string,
  body: Record<string, unknown>
) {
  return apiPost<SicrediWebhookResult>(`/config/atualizar-webhook-boleto-sicredi/${webhookId}`, { companyId, ...body }, token)
}

export function testCoraConnection(token: string, companyId: string) {
  return apiPost<{ message: string }>('/config/cora/test', { companyId }, token)
}

export interface CoraPartnerCheck {
  mode: 'production' | 'test'
  environment: 'production' | 'stage'
  configured: boolean
  clientIdStart: string | null
  accepted: boolean
  error: string | null
}

// Só a matriz: confere se a Cora aceita o aplicativo parceiro que o sistema usa agora.
export function checkCoraPartnerApp(token: string, companyId: string) {
  return apiPost<CoraPartnerCheck>('/config/cora/partner/check', { companyId }, token)
}

// Parceria Cora (OAuth): a empresa autoriza o Controle Dois na própria conta Cora.
export interface CoraPartnerInfo {
  available: boolean
  environment: 'stage' | 'production'
  connected: boolean
  connected_at?: string | null
}

export const CORA_CONNECT_STORAGE_KEY = 'c2_cora_connect_company'

export function fetchCoraPartnerInfo(token: string, companyId: string) {
  return apiGet<CoraPartnerInfo>('/config/cora/partner/info', { companyId }, token)
}

export function fetchCoraAuthorizeUrl(token: string, companyId: string) {
  return apiPost<{ url: string }>('/config/cora/partner/authorize-url', { companyId }, token)
}

export function finishCoraConnection(token: string, payload: { companyId: string; code: string; state: string }) {
  return apiPost<{ message: string }>('/config/cora/partner/callback', payload, token)
}

export function disconnectCora(token: string, companyId: string) {
  return apiPost<{ message: string }>('/config/cora/partner/disconnect', { companyId }, token)
}

export function registerCoraWebhook(token: string, companyId: string) {
  return apiPost<{ message: string; url: string }>('/config/cora/webhook', { companyId }, token)
}
