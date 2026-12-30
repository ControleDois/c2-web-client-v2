import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { RefreshIcon } from '../components/icons'
import { ApiError } from '../lib/api'
import type { AuthSession } from '../lib/auth'
import {
  fetchFiscalApiAccounts,
  updateFiscalApiAccount,
  type FiscalApiAccount,
  type FiscalApiAccountChanges,
} from '../lib/fiscalApiAccounts'
import { formatDate } from '../lib/format'

interface FiscalApiAccountsPageProps {
  session: AuthSession
}

interface PendingChange {
  account: FiscalApiAccount
  changes: FiscalApiAccountChanges
  title: string
  message: string
  confirmLabel: string
  danger: boolean
}

const buttonClass =
  'rounded-lg border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] disabled:opacity-60'

function isWaiting(account: FiscalApiAccount) {
  return !account.live_enabled && account.live_requested_at !== null && account.status === 'active'
}

function situation(account: FiscalApiAccount) {
  if (account.status === 'blocked') return { label: 'Bloqueada', className: 'bg-[var(--red-100)] text-[var(--red-500)]' }
  if (account.live_enabled) return { label: 'Em produção', className: 'bg-[var(--blue-100)] text-[var(--blue-700)]' }
  if (isWaiting(account)) return { label: 'Pediu produção', className: 'bg-[var(--page)] text-[var(--amber-500)]' }
  return { label: 'Só testes', className: 'bg-[var(--page)] text-[var(--ink-soft)]' }
}

function LimitForm({ account, onSave }: { account: FiscalApiAccount; onSave: (limit: number | null) => Promise<void> }) {
  const saved = account.monthly_document_limit === null ? '' : String(account.monthly_document_limit)
  const [value, setValue] = useState(saved)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    await onSave(value === '' ? null : Number(value))
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <input
        inputMode="numeric"
        maxLength={7}
        aria-label={`Limite mensal de ${account.name}`}
        placeholder="Sem limite"
        value={value}
        onChange={(event) => setValue(event.target.value.replace(/\D/g, ''))}
        className="w-28 rounded-lg bg-[var(--page)] px-3 py-1.5 text-[13px] text-[var(--ink)] ring-1 ring-transparent focus:ring-[var(--blue-300)] focus:outline-none"
      />
      {value !== saved && (
        <button type="submit" disabled={saving} className={buttonClass}>
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      )}
    </form>
  )
}

// Contas do portal de desenvolvedores (API de NF-e, NFC-e e NFS-e): a matriz libera a produção,
// bloqueia e define quantas notas cada conta pode emitir por mês.
export function FiscalApiAccountsPage({ session }: FiscalApiAccountsPageProps) {
  const token = session.token.token
  const [accounts, setAccounts] = useState<FiscalApiAccount[] | null>(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingChange | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    return fetchFiscalApiAccounts(token)
      .then(setAccounts)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Não foi possível carregar as contas da API.'))
      .finally(() => setLoading(false))
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  async function save(account: FiscalApiAccount, changes: FiscalApiAccountChanges) {
    try {
      await updateFiscalApiAccount(token, account.id, changes)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível salvar a conta.')
    }
  }

  async function confirmPending() {
    if (!pending) return
    setSaving(true)
    await save(pending.account, pending.changes)
    setSaving(false)
    setPending(null)
  }

  function askLive(account: FiscalApiAccount) {
    setPending(
      account.live_enabled
        ? {
            account,
            changes: { live_enabled: false },
            title: 'Voltar para só testes?',
            message: `${account.name} deixa de emitir notas de verdade até a produção ser liberada de novo.`,
            confirmLabel: 'Voltar para testes',
            danger: true,
          }
        : {
            account,
            changes: { live_enabled: true },
            title: 'Liberar a produção?',
            message: `${account.name} vai poder emitir notas com valor fiscal pela API.`,
            confirmLabel: 'Liberar',
            danger: false,
          }
    )
  }

  function askStatus(account: FiscalApiAccount) {
    const blocked = account.status === 'blocked'
    setPending({
      account,
      changes: { status: blocked ? 'active' : 'blocked' },
      title: blocked ? 'Desbloquear a conta?' : 'Bloquear a conta?',
      message: blocked
        ? `${account.name} volta a usar o painel e as chaves da API.`
        : `As chaves de API de ${account.name} param de funcionar na hora, inclusive as de teste.`,
      confirmLabel: blocked ? 'Desbloquear' : 'Bloquear',
      danger: !blocked,
    })
  }

  const term = search.trim().toLowerCase()
  const visible = (accounts ?? []).filter((account) =>
    [account.name, account.email, account.document ?? ''].some((field) => field.toLowerCase().includes(term))
  )
  const waiting = (accounts ?? []).filter(isWaiting).length

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold tracking-wide text-[var(--blue-700)] uppercase">Matriz</p>
          <h1 className="mt-0.5 text-[22px] font-bold tracking-tight text-[var(--ink)]">Contas da API de notas</h1>
          <p className="mt-1 max-w-3xl text-[13px] text-[var(--ink-soft)]">
            Quem se cadastrou no portal de desenvolvedores para emitir NF-e, NFC-e e NFS-e pela nossa API. Os testes são livres; a
            produção só funciona depois de liberada aqui.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <RefreshIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error && <p className="rounded-xl bg-[var(--red-100)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--red-500)]">{error}</p>}

      {waiting > 0 && (
        <p className="rounded-2xl border border-[var(--amber-500)] bg-[var(--surface)] px-4 py-3 text-[13px] text-[var(--ink)]">
          {waiting === 1 ? '1 conta está esperando' : `${waiting} contas estão esperando`} a liberação da produção.
        </p>
      )}

      {accounts && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <input
            type="search"
            aria-label="Buscar conta"
            placeholder="Buscar por nome, e-mail ou documento"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full max-w-md rounded-xl bg-[var(--page)] px-3.5 py-2.5 text-[14px] text-[var(--ink)] ring-1 ring-transparent focus:ring-[var(--blue-300)] focus:outline-none"
          />

          {visible.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--ink-soft)]">
              {accounts.length === 0 ? 'Ninguém se cadastrou na API ainda.' : 'Nenhuma conta encontrada.'}
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[960px] text-[13px]">
                <thead>
                  <tr className="text-left text-[11.5px] font-semibold text-[var(--muted)] uppercase">
                    <th className="py-2 pr-3">Conta</th>
                    <th className="py-2 pr-3">Situação</th>
                    <th className="py-2 pr-3 text-right">Empresas</th>
                    <th className="py-2 pr-3 text-right">Notas no mês</th>
                    <th className="py-2 pr-3">Limite mensal</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((account) => {
                    const { label, className } = situation(account)
                    return (
                      <tr key={account.id} className="border-t border-[var(--border)]">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[var(--ink)]">{account.name}</p>
                          <p className="text-[12px] text-[var(--ink-soft)]">
                            {[account.email, account.phone, account.document].filter(Boolean).join(' · ')}
                          </p>
                          <p className="text-[12px] text-[var(--muted)]">
                            Desde {formatDate(account.created_at)}
                            {!account.email_verified_at && ' · e-mail não confirmado'}
                          </p>
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap ${className}`}>{label}</span>
                        </td>
                        <td className="py-3 pr-3 text-right text-[var(--ink)] tabular-nums">{account.companies_count}</td>
                        <td className="py-3 pr-3 text-right text-[var(--ink)] tabular-nums">{account.month_documents}</td>
                        <td className="py-3 pr-3">
                          <LimitForm
                            key={`${account.id}-${account.monthly_document_limit}`}
                            account={account}
                            onSave={(limit) => save(account, { monthly_document_limit: limit })}
                          />
                        </td>
                        <td className="py-3">
                          <div className="flex justify-end gap-2">
                            {isWaiting(account) ? (
                              <button
                                type="button"
                                onClick={() => askLive(account)}
                                className="rounded-lg bg-[var(--blue-500)] px-3 py-1.5 text-[12.5px] font-bold whitespace-nowrap text-white hover:bg-[var(--blue-700)]"
                              >
                                Liberar produção
                              </button>
                            ) : (
                              <button type="button" onClick={() => askLive(account)} className={`${buttonClass} whitespace-nowrap`}>
                                {account.live_enabled ? 'Voltar para testes' : 'Liberar produção'}
                              </button>
                            )}
                            <button type="button" onClick={() => askStatus(account)} className={buttonClass}>
                              {account.status === 'blocked' ? 'Desbloquear' : 'Bloquear'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ''}
        message={pending?.message ?? ''}
        confirmLabel={pending?.confirmLabel}
        danger={pending?.danger}
        loading={saving}
        onConfirm={confirmPending}
        onCancel={() => setPending(null)}
      />
    </div>
  )
}
