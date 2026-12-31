import { apiDelete, apiGet, apiPost, apiPostForm, apiPut } from './api'
import type { CatalogChannelImage } from './catalog'
import type { ProductComplementPayload, ProductComplementRecord } from './products'

export type ProductSort = 'name' | 'code' | 'manual'

export interface EditorShop {
  name: string
  link_url: string | null
  is_active: boolean
  is_open_now: boolean
  color_default: string
  color_background: string | null
  banner_url: string | null
  product_sort: ProductSort
  delivery_fee: number
  minimum_order_value: number
  estimated_delivery_minutes: number | null
}

export interface EditorCategory {
  id: string
  name: string
  position: number | null
}

export interface EditorProduct {
  product_id: string
  code: number | null
  name: string
  product_name: string
  // Vazio = o cardápio mostra a descrição do cadastro (product_description)
  description: string
  product_description: string
  price: number
  product_price: number
  active: boolean
  position: number | null
  categories: { id: string; position: number | null }[]
  images: CatalogChannelImage[]
  complement_count: number
}

export interface EditorProductDetails extends EditorProduct {
  complements: ProductComplementRecord[]
}

export interface CatalogEditorData {
  shop: EditorShop
  categories: EditorCategory[]
  products: EditorProduct[]
}

// Produtos de uma categoria, já na ordem do cardápio. id null = sem categoria ("Outros").
export interface CatalogGroup {
  id: string | null
  name: string
  products: EditorProduct[]
}

// Chave do grupo na tela; o sem categoria não tem id.
export const groupKey = (id: string | null) => id ?? 'none'

const BASE = '/catalog/own/editor'
const withCompany = (path: string, companyId: string) => `${BASE}${path}?companyId=${encodeURIComponent(companyId)}`

export const fetchCatalogEditor = (token: string, companyId: string) =>
  apiGet<CatalogEditorData>(BASE, { companyId }, token)

export const fetchEditorProduct = (token: string, companyId: string, productId: string) =>
  apiGet<EditorProductDetails>(`${BASE}/products/${productId}`, { companyId }, token)

// Só muda o que for enviado.
export const saveEditorProduct = (
  token: string,
  companyId: string,
  productId: string,
  data: {
    active?: boolean
    name?: string
    description?: string
    price?: number
    category_ids?: string[]
    complements?: ProductComplementPayload[]
  }
) => apiPut<EditorProductDetails>(withCompany(`/products/${productId}`, companyId), data, token)

// Fotos na ordem desejada: a primeira é a capa.
export const reorderEditorImages = (token: string, companyId: string, productId: string, ids: string[]) =>
  apiPut<CatalogChannelImage[]>(withCompany(`/products/${productId}/images`, companyId), { ids }, token)

export const reorderEditorProducts = (
  token: string,
  companyId: string,
  data: { category_id: string | null; ids?: string[]; product_id?: string; from_category_id?: string | null }
) =>
  apiPost<{ product_sort: ProductSort; products: EditorProduct[] }>(withCompany('/reorder', companyId), data, token)

export const saveAppearance = (
  token: string,
  companyId: string,
  data: { color_default?: string; color_background?: string | null; product_sort?: ProductSort }
) => apiPut<{ ok: true; products?: EditorProduct[] }>(withCompany('/appearance', companyId), data, token)

export function uploadCatalogBanner(token: string, companyId: string, file: File) {
  const form = new FormData()
  form.append('file', file)
  return apiPostForm<{ banner_url: string }>(withCompany('/banner', companyId), form, token)
}

export const deleteCatalogBanner = (token: string, companyId: string) =>
  apiDelete<{ ok: true }>(withCompany('/banner', companyId), token)

// A mesma ordem que o servidor usa no cardápio público (app/Helpers/catalogOrder.ts).
function nullsLast(a: number | null, b: number | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a - b
}

const byName = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base', numeric: true })

const positionIn = (product: EditorProduct, categoryId: string | null) =>
  categoryId === null ? product.position : (product.categories.find((entry) => entry.id === categoryId)?.position ?? null)

export function groupProducts(
  categories: EditorCategory[],
  products: EditorProduct[],
  sort: ProductSort
): CatalogGroup[] {
  const groups: CatalogGroup[] = categories.map((category) => ({ id: category.id, name: category.name, products: [] }))
  const byId = new Map(groups.map((group) => [group.id, group]))
  const uncategorized: CatalogGroup = { id: null, name: 'Outros', products: [] }

  for (const product of products) {
    const owners = product.categories.map((entry) => byId.get(entry.id)).filter((group) => group !== undefined)
    if (owners.length === 0) uncategorized.products.push(product)
    for (const group of owners) group.products.push(product)
  }
  if (uncategorized.products.length) groups.push(uncategorized)

  for (const group of groups) {
    group.products.sort((a, b) => {
      let result = 0
      if (sort === 'code') result = nullsLast(a.code, b.code)
      if (sort === 'manual') result = nullsLast(positionIn(a, group.id), positionIn(b, group.id))
      return result || byName(a.name, b.name)
    })
  }
  return groups
}

// Grava nos produtos a posição que eles têm nos grupos, para a tela mudar na hora, antes da resposta do servidor.
export function withGroupPositions(products: EditorProduct[], groups: CatalogGroup[]): EditorProduct[] {
  const positions = new Map<string, number>()
  for (const group of groups) {
    group.products.forEach((product, index) => positions.set(`${group.id ?? ''}:${product.product_id}`, index + 1))
  }
  return products.map((product) => ({
    ...product,
    position: positions.get(`:${product.product_id}`) ?? product.position,
    categories: product.categories.map((entry) => ({
      ...entry,
      position: positions.get(`${entry.id}:${product.product_id}`) ?? entry.position,
    })),
  }))
}
