export const SYSTEM_TYPE_LABELS: Record<number, string> = {
  0: 'Padrão Geral',
  1: 'Proteção Veicular',
  2: 'Financeiro',
  3: 'Juros / Empréstimos',
  4: 'Controle de Mídia',
  5: 'Sistema ERP',
  6: 'Locação de Veículos',
  7: 'Oficina de Motos',
  8: 'Distribuidora de Bebidas',
  9: 'Guincho / Cegonha',
  10: 'Vestuário e Acessórios',
  11: 'CRM / Gestão de Leads',
  12: 'Sorveteria',
  13: 'Grupo Clube',
  14: 'Pizzaria',
  15: 'Lanchonete',
  16: 'Hamburgeria',
  17: 'Padaria',
  18: 'SoftwareHouse / TI',
  19: 'Garagem do Investidor',
  20: 'Vidraçaria',
  21: 'Mercearia',
  22: 'Chaveiro',
  23: 'Contabilidade',
  24: 'Açaí',
}

// Mídia e Grupo Clube estão desativados: não dá para escolher, mas quem já usa continua vendo o nome.
const DISABLED_SYSTEM_TYPES = [4, 13]

export function systemTypeOptions(current?: number | string | null): [string, string][] {
  return Object.entries(SYSTEM_TYPE_LABELS).filter(
    ([value]) => !DISABLED_SYSTEM_TYPES.includes(Number(value)) || value === String(current),
  )
}

export const SYSTEM_TYPE_PROTECAO_VEICULAR = 1
export const SYSTEM_TYPE_EMPRESTIMO = 3
export const SYSTEM_TYPE_LOCACAO_VEICULOS = 6
export const SYSTEM_TYPE_DISTRIBUIDORA_BEBIDAS = 8
export const SYSTEM_TYPE_PIZZARIA = 14
export const SYSTEM_TYPE_LANCHONETE = 15
export const SYSTEM_TYPE_HAMBURGUERIA = 16
export const SYSTEM_TYPE_PADARIA = 17
export const SYSTEM_TYPE_SOFTWARE_HOUSE = 18
export const SYSTEM_TYPE_GARAGEM_INVESTIDOR = 19
export const SYSTEM_TYPE_VIDRACARIA = 20
export const SYSTEM_TYPE_MERCEARIA = 21
export const SYSTEM_TYPE_CHAVEIRO = 22
export const SYSTEM_TYPE_CONTABILIDADE = 23
export const SYSTEM_TYPE_ACAI = 24
// Loja Online cobre qualquer nicho com delivery/cardápio próprio (inclui os
// 4 nichos de comida - Pizzaria/Lanchonete ficavam de fora antes por omissão,
// não por design; corrigido junto da criação de Hamburgeria/Padaria).
export const SYSTEM_TYPES_LOJA_ONLINE = [8, 10, 12, 14, 15, 16, 17, 24]
export const SYSTEM_TYPES_VISTORIAS = [6, 7, 9]

export function isProtecaoVeicular(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_PROTECAO_VEICULAR
}

export function isLocacaoVeiculos(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_LOCACAO_VEICULOS
}

export function isEmprestimo(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_EMPRESTIMO
}

// Distribuidora de bebidas: vende produtos e atende por delivery (iFood, Zé
// Delivery e cardápio próprio) - sem veículos, vistoria, busca de veículo nem
// o relatório de faturamento do guincho; tem o grupo Delivery no menu.
export function isDistribuidoraBebidas(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_DISTRIBUIDORA_BEBIDAS
}

// Nicho sem veículos: não usa vistoria, busca de veículo nem o relatório de
// faturamento do guincho — só Dashboard/Pessoas/Produtos/Vendas + Fiscal.
export function isPizzaria(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_PIZZARIA
}

export function isLanchonete(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_LANCHONETE
}

// Açaiteria: segue o padrão da Lanchonete (menu, delivery, estoque, mesas e cardápio).
export function isAcai(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_ACAI
}

export function isHamburgueria(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_HAMBURGUERIA
}

// Padaria não tem nem Vendas no menu Principal (vira Dashboard/Pessoas/
// Produtos só) — ver AppShell.tsx, que trata esse caso à parte antes de
// cair no formato genérico "sem veículo" dos outros 3.
export function isPadaria(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_PADARIA
}

// Mercearia/mercadinho: venda de balcão e PDV (Venda Rápida) com produtos de código de barras,
// estoque e fiscal. Sem veículos; usa o menu padrão dos nichos sem veículo.
export function isMercearia(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_MERCEARIA
}

// Chaveiro: cadastro de pessoas, produtos e serviços, Venda Rápida (PDV) com financeiro.
// Sem veículos, sem delivery.
export function isChaveiro(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_CHAVEIRO
}

// Contabilidade: escritório contábil do ecossistema. Cadastra os contadores dele e as empresas
// clientes se vinculam a ele (Configurações → Contabilidade). Sem veículos, sem delivery.
export function isContabilidade(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_CONTABILIDADE
}

// Não confundir com o nicho 0 "Padrão Geral" (default histórico usado por
// dezenas de empresas sem niche definido, de ramos bem diferentes) - esse
// aqui é um nicho próprio e isolado, só pra empresa que presta serviço de
// TI/software (ex: Prime Tech).
export function isSoftwareHouse(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_SOFTWARE_HOUSE
}

// Pizzaria, Lanchonete, Hamburgeria, Padaria, SoftwareHouse/TI e Distribuidora de Bebidas compartilham
// o traço "sem veículo" (sem grupo Operação, sem relatório de faturamento
// do guincho) — ficam como nichos distintos porque o menu Principal de cada
// um pode divergir (ver Padaria acima).
export function isNoVehicleNiche(systemType?: number): boolean {
  return (
    isPizzaria(systemType) ||
    isLanchonete(systemType) ||
    isAcai(systemType) ||
    isHamburgueria(systemType) ||
    isPadaria(systemType) ||
    isSoftwareHouse(systemType) ||
    isVidracaria(systemType) ||
    isMercearia(systemType) ||
    isChaveiro(systemType) ||
    isContabilidade(systemType) ||
    isDistribuidoraBebidas(systemType)
  )
}

export function isLojaOnline(systemType?: number): boolean {
  return systemType !== undefined && SYSTEM_TYPES_LOJA_ONLINE.includes(systemType)
}

export function isVistoriasNiche(systemType?: number): boolean {
  return systemType !== undefined && SYSTEM_TYPES_VISTORIAS.includes(systemType)
}

// Compra/reforma/revenda de veículos usados visando lucro, mais um módulo
// de outros investimentos (imóveis, empréstimos a terceiros, aplicações).
// Reaproveita o mesmo Vehicle/VehicleSaleContract de isLocacaoVeiculos, mas
// não é locação - por isso tem nav própria (sem vistoria/busca de veículo,
// que são específicas do fluxo de guincho/locadora).
export function isGaragemInvestidor(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_GARAGEM_INVESTIDOR
}

// Vidraçaria/esquadrias: orçamento por itens com medidas (largura × altura),
// preço calculado por m² de vidro + ferragens + mão de obra. Sem veículos.
export function isVidracaria(systemType?: number): boolean {
  return systemType === SYSTEM_TYPE_VIDRACARIA
}

// Nichos com controle de estoque completo (produtos, insumos e ficha técnica): comida, mercearia, distribuidora, chaveiro.
export function hasStockControl(systemType?: number): boolean {
  return isNoVehicleNiche(systemType) && !isVidracaria(systemType) && !isSoftwareHouse(systemType)
}
