import { apiGet } from './api'

export type IbsCbsDocument = 'nfe' | 'nfce' | 'nfse'

export interface IbsCbsClass {
  codigo: string
  situacao_tributaria: string
  reducao_ibs: number
  reducao_cbs: number
  documentos: IbsCbsDocument[]
  descricao: string
}

let cached: Promise<IbsCbsClass[]> | null = null

export function fetchIbsCbsClasses(token: string): Promise<IbsCbsClass[]> {
  cached ??= apiGet<IbsCbsClass[]>('/ibs-cbs/classificacoes', {}, token).catch((error) => {
    cached = null
    throw error
  })
  return cached
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export function searchIbsCbsClasses(classes: IbsCbsClass[], query: string, documents: IbsCbsDocument[]) {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return classes.filter((item) => {
    const text = plain(`${item.codigo} ${item.descricao}`)
    return documents.some((document) => item.documentos.includes(document)) && words.every((word) => text.includes(word))
  })
}

export function ibsCbsRateLabel(item: IbsCbsClass): string {
  if (['400', '410'].includes(item.situacao_tributaria)) return 'Sem cobrança de IBS e CBS'
  if (item.situacao_tributaria === '000') return 'Alíquota cheia'
  if (item.reducao_ibs !== item.reducao_cbs) return `Redução de ${item.reducao_ibs}% no IBS e ${item.reducao_cbs}% na CBS`
  return item.reducao_cbs === 100 ? 'Alíquota zero' : `Redução de ${item.reducao_cbs}% na alíquota`
}
