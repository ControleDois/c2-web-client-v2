import { useEffect, useState } from 'react'
import {
  createNnfoodAuthorizationUrl,
  disconnectNnfoodStore,
  fetchNnfoodStores,
  linkNnfoodStore,
  updateNnfoodStore,
  type NnfoodStoreRecord,
} from '../../lib/nnfood'
import { ApiError } from '../../lib/api'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { CheckCircleIcon, CopyIcon, TrashIcon } from '../../components/icons'
import type { AuthSession, AuthCompany } from '../../lib/auth'

interface NnfoodStoreCardProps {
  session: AuthSession
  company: AuthCompany
}

const messageOf = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback)

export function NnfoodStoreCard({ session, company }: NnfoodStoreCardProps) {
  const token = session.token.token
  const [stores, setStores] = useState<NnfoodStoreRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [shopId, setShopId] = useState('')
  const [removing, setRemoving] = useState<NnfoodStoreRecord | null>(null)

  function load() {
    setLoading(true)
    fetchNnfoodStores(token, company.id)
      .then(setStores)
      .catch((err) => setError(messageOf(err, 'Não foi possível carregar as lojas da 99Food.')))
      .finally(() => setLoading(false))
  }

  useEffect(load, [company.id, token])

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(messageOf(err, fallback))
    } finally {
      setBusy(false)
    }
  }

  const generateLink = () =>
    run(async () => setUrl((await createNnfoodAuthorizationUrl(token, company.id)).url), 'Não foi possível gerar o link.')

  const link = () =>
    run(async () => {
      await linkNnfoodStore(token, company.id, shopId.trim())
      setShopId('')
      setUrl(null)
      load()
    }, 'Não foi possível conectar a loja.')

  const toggleAutoConfirm = (store: NnfoodStoreRecord) =>
    run(async () => {
      const updated = await updateNnfoodStore(token, store.id, !store.auto_confirm)
      setStores((current) => current.map((item) => (item.id === updated.id ? updated : item)))
    }, 'Não foi possível salvar.')

  const disconnect = () =>
    run(async () => {
      if (!removing) return
      await disconnectNnfoodStore(token, removing.id)
      load()
    }, 'Não foi possível desconectar a loja.').then(() => setRemoving(null))

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-[var(--page)] p-4">
      <div>
        <p className="text-[12.5px] font-bold text-[var(--ink)]">1. Autorize o aplicativo da Controle Dois</p>
        <p className="mt-0.5 text-[11.5px] text-[var(--muted)]">
          O link vale 7 dias e só funciona para o administrador da loja na 99Food. Cada loja fica ligada a um sistema por
          vez: ao autorizar, ela sai do sistema em que estava.
        </p>
        <button
          type="button"
          onClick={generateLink}
          disabled={busy}
          className="mt-2 rounded-lg bg-[var(--blue-500)] px-3 py-1.5 text-[11.5px] font-bold text-white hover:bg-[var(--blue-700)] disabled:opacity-60"
        >
          Gerar link de autorização
        </button>
        {url && (
          <div className="mt-2 flex items-center gap-2">
            <a href={url} target="_blank" rel="noreferrer" className="text-[12px] font-semibold text-[var(--blue-700)] hover:underline">
              Abrir a 99Food para autorizar →
            </a>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(url)}
              title="Copiar link"
              className="flex h-8 w-8 flex-none items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              <CopyIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div>
        <p className="text-[12.5px] font-bold text-[var(--ink)]">2. Informe o ID da loja na 99Food</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={shopId}
            onChange={(event) => setShopId(event.target.value)}
            placeholder="ID da loja (só números)"
            className="min-w-[220px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[12.5px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--blue-500)] focus:outline-none"
          />
          <button
            type="button"
            onClick={link}
            disabled={busy || !shopId.trim()}
            className="rounded-lg bg-[var(--blue-500)] px-3.5 py-2 text-[12px] font-bold text-white hover:bg-[var(--blue-700)] disabled:opacity-60"
          >
            Conectar
          </button>
        </div>
      </div>

      {error && <p className="text-[12px] font-medium text-[var(--red-500)]">{error}</p>}

      {loading ? (
        <div className="h-14 animate-pulse rounded-xl bg-[var(--surface)]" />
      ) : stores.length === 0 ? (
        <p className="text-[12.5px] text-[var(--muted)]">Nenhuma loja conectada ainda.</p>
      ) : (
        stores.map((store) => (
          <div key={store.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-[var(--ink)]">{store.shop_name || 'Loja 99Food'}</p>
                <p className="truncate text-[11px] text-[var(--muted)]">ID: {store.shop_id}</p>
              </div>
              <span className="flex flex-none items-center gap-1 rounded-full bg-[var(--green-100)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--green-600)]">
                <CheckCircleIcon className="h-3 w-3" /> Conectada
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[12px] text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={store.auto_confirm}
                  disabled={busy}
                  onChange={() => toggleAutoConfirm(store)}
                  className="h-4 w-4 accent-[var(--blue-500)]"
                />
                Aceitar pedidos automaticamente
              </label>
              <button
                type="button"
                onClick={() => setRemoving(store)}
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-bold text-[var(--red-500)] hover:bg-[var(--red-100)]"
              >
                <TrashIcon className="h-3.5 w-3.5" /> Desconectar
              </button>
            </div>
            {!store.auto_confirm && (
              <p className="mt-1.5 text-[11.5px] text-[var(--amber-500)]">
                Aceite cada pedido em até 5 minutos, senão a 99Food cancela.
              </p>
            )}
          </div>
        ))
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        title="Desconectar loja"
        message={`Os pedidos novos de "${removing?.shop_name || removing?.shop_id}" na 99Food vão parar de chegar aqui. Deseja desconectar?`}
        confirmLabel="Desconectar"
        loading={busy}
        onConfirm={disconnect}
        onCancel={() => setRemoving(null)}
      />
    </div>
  )
}
