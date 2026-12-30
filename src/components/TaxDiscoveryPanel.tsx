import { useState } from 'react'
import { ApiError } from '../lib/api'
import {
  applyTaxDiscovery,
  applyTaxRegime,
  fetchTaxDiscovery,
  type TaxDiscovery,
  type TaxDiscoveryItem,
  type TaxSuggestion,
} from '../lib/taxDiscovery'

interface TaxDiscoveryPanelProps {
  token: string
  companyId: string
  onApplied: () => void
}

const PAGE_SIZE = 20
const percent = (value: number) => `${String(value).replace('.', ',')}%`

function describe({ ncm, cest, profile }: TaxSuggestion): string {
  const parts = [
    `NCM ${ncm}`,
    `ICMS ${profile.icms_situacao_tributaria}${profile.icms_aliquota ? ` de ${percent(profile.icms_aliquota)}` : ''}`,
    `PIS/COFINS ${profile.pis_situacao_tributaria}${
      profile.pis_aliquota_porcentual
        ? ` de ${percent(profile.pis_aliquota_porcentual)} e ${percent(profile.cofins_aliquota_porcentual)}`
        : ''
    }`,
  ]
  if (cest) parts.push(`CEST ${cest}`)
  if (profile.ibs_cbs_classificacao_tributaria) parts.push(`IBS/CBS ${profile.ibs_cbs_classificacao_tributaria}`)
  return parts.join(' · ')
}

export function TaxDiscoveryPanel({ token, companyId, onApplied }: TaxDiscoveryPanelProps) {
  const [data, setData] = useState<TaxDiscovery | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState<'search' | 'regime' | 'apply' | null>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  function show(result: TaxDiscovery) {
    setData(result)
    setPage(1)
    setSelected(
      new Set(
        result.items
          .filter((item) => item.status === 'empty' && item.suggestion?.confidence === 'sure')
          .map((item) => item.id)
      )
    )
  }

  async function run(action: 'search' | 'regime' | 'apply', task: () => Promise<string | null>) {
    setBusy(action)
    setMessage(null)
    try {
      const text = await task()
      if (text) setMessage({ text, error: false })
    } catch (error) {
      setMessage({
        text: error instanceof ApiError ? error.message : 'Não foi possível descobrir a tributação.',
        error: true,
      })
    } finally {
      setBusy(null)
    }
  }

  const search = () =>
    run('search', async () => {
      show(await fetchTaxDiscovery(token, companyId))
      return null
    })

  const fixRegime = () =>
    run('regime', async () => {
      show(await applyTaxRegime(token, companyId))
      return 'Regime da empresa corrigido.'
    })

  const apply = () =>
    run('apply', async () => {
      const { applied } = await applyTaxDiscovery(token, companyId, [...selected])
      show(await fetchTaxDiscovery(token, companyId))
      onApplied()
      return applied === 1 ? 'Tributação aplicada em 1 produto.' : `Tributação aplicada em ${applied} produtos.`
    })

  const pending = (data?.items ?? [])
    .filter((item) => item.suggestion && item.status !== 'ok')
    .sort((a, b) => Number(b.suggestion!.confidence === 'sure') - Number(a.suggestion!.confidence === 'sure'))
  const count = (status: TaxDiscoveryItem['status']) => data?.items.filter((item) => item.status === status).length ?? 0
  const lastPage = Math.max(1, Math.ceil(pending.length / PAGE_SIZE))
  const visible = pending.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const wrongRegime = !!data?.regime.recommended && data.regime.recommended !== data.regime.current

  function toggle(id: string) {
    setSelected((previous) => {
      const next = new Set(previous)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-[640px]">
          <h2 className="text-[14px] font-bold text-[var(--ink)]">Tributação automática</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-soft)]">
            Consulta o regime da empresa na Receita e compara cada produto com a lei e com as notas de compra. À noite, os
            produtos sem tributação são preenchidos sozinhos quando não há dúvida.
          </p>
        </div>
        <button
          type="button"
          onClick={search}
          disabled={busy !== null}
          className="rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[var(--blue-700)] disabled:opacity-60"
        >
          {busy === 'search' ? 'Buscando…' : 'Descobrir tributação'}
        </button>
      </div>

      {message && (
        <p
          role="status"
          className={`rounded-xl px-3.5 py-2.5 text-[13px] font-medium ${
            message.error ? 'bg-[var(--red-100)] text-[var(--red-500)]' : 'bg-[var(--blue-100)] text-[var(--blue-700)]'
          }`}
        >
          {message.text}
        </p>
      )}

      {data && wrongRegime && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--red-100)] px-3.5 py-3">
          <p className="max-w-[640px] text-[13px] text-[var(--ink)]">
            <strong>Regime errado.</strong> A empresa está como {data.regime.current_name}, mas na Receita consta{' '}
            {data.regime.recommended_name}. Corrija antes de aplicar a tributação.
          </p>
          <button
            type="button"
            onClick={fixRegime}
            disabled={busy !== null}
            className="rounded-xl bg-[var(--red-500)] px-3.5 py-2 text-[13px] font-bold text-white disabled:opacity-60"
          >
            {busy === 'regime' ? 'Corrigindo…' : `Mudar para ${data.regime.recommended_name}`}
          </button>
        </div>
      )}

      {data && !data.regime.source && (
        <p className="text-[12.5px] text-[var(--ink-soft)]">
          Não foi possível consultar o CNPJ na Receita agora. O regime usado é o do cadastro: {data.regime.current_name}.
        </p>
      )}

      {data && (
        <p className="text-[12.5px] text-[var(--ink-soft)]">
          {count('ok')} certos, {count('empty')} sem tributação, {count('different')} diferentes do encontrado e{' '}
          {count('unknown')} sem NCM.
        </p>
      )}

      {visible.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold tracking-wide text-[var(--muted)] uppercase">
                <th className="w-10 pb-2.5 pl-3" aria-label="Selecionar" />
                <th className="pb-2.5 pr-4">Produto</th>
                <th className="pb-2.5 pr-4">Tributação encontrada</th>
                <th className="pb-2.5 pr-3">Situação</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id} className="border-b border-[var(--border)] align-top last:border-none">
                  <td className="py-2.5 pl-3">
                    <input
                      type="checkbox"
                      checked={selected.has(item.id)}
                      onChange={() => toggle(item.id)}
                      className="h-4 w-4 accent-[var(--blue-500)]"
                      aria-label={`Selecionar ${item.name}`}
                    />
                  </td>
                  <td className="py-2.5 pr-4">
                    <p className="font-medium text-[var(--ink)]">{item.name}</p>
                    <p className="text-[12px] text-[var(--muted)]">
                      {item.current
                        ? `Hoje: NCM ${item.ncm ?? 'vazio'} · ICMS ${item.current.icms_situacao_tributaria} · PIS/COFINS ${item.current.pis_situacao_tributaria}`
                        : 'Sem tributação'}
                    </p>
                  </td>
                  <td className="py-2.5 pr-4">
                    <p className="text-[var(--ink)]">{describe(item.suggestion!)}</p>
                    <p className="max-w-[520px] text-[12px] text-[var(--muted)]">{item.suggestion!.reasons.join(' ')}</p>
                  </td>
                  <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">
                    {item.suggestion!.confidence === 'sure' ? (
                      <span className="text-[var(--blue-700)]">Sem dúvida</span>
                    ) : (
                      <span className="text-[var(--red-500)]">Conferir</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && pending.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12.5px] text-[var(--ink-soft)]">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Anterior
            </button>
            {page} / {lastPage}
            <button
              type="button"
              disabled={page >= lastPage}
              onClick={() => setPage(page + 1)}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Próxima
            </button>
          </div>
          <button
            type="button"
            onClick={apply}
            disabled={busy !== null || wrongRegime || selected.size === 0}
            className="rounded-xl bg-[var(--blue-500)] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[var(--blue-700)] disabled:opacity-50"
          >
            {busy === 'apply' ? 'Aplicando…' : `Aplicar em ${selected.size} produto${selected.size === 1 ? '' : 's'}`}
          </button>
        </div>
      )}
    </section>
  )
}
