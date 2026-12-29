import { useState } from 'react'
import type { ConfigPayload } from '../../lib/config'
import { ApiError } from '../../lib/api'
import { testNnfoodCredentials, type NnfoodCredentialsCheck } from '../../lib/nnfood'
import { SectionCard } from '../../components/SectionCard'
import { TextField } from '../../components/form/TextField'
import { KeyIcon } from '../../components/icons'
import type { AuthSession, AuthCompany } from '../../lib/auth'

interface NnfoodCredentialsCardProps {
  value: ConfigPayload
  onChange: (patch: Partial<ConfigPayload>) => void
  session: AuthSession
  company: AuthCompany
}

const FIELDS = [
  { key: 'nnfood_app_id', label: 'App ID (produção)', secret: false },
  { key: 'nnfood_app_secret', label: 'App Secret (produção)', secret: true },
  { key: 'nnfood_test_app_id', label: 'App ID (teste / homologação)', secret: false },
  { key: 'nnfood_test_app_secret', label: 'App Secret (teste / homologação)', secret: true },
] as const

// Só na empresa matriz: um aplicativo da 99Food para toda a plataforma.
export function NnfoodCredentialsCard({ value, onChange, session, company }: NnfoodCredentialsCardProps) {
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<NnfoodCredentialsCheck | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleCheck() {
    setChecking(true)
    setCheck(null)
    setError(null)
    try {
      setCheck(await testNnfoodCredentials(session.token.token, company.id))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível testar as credenciais da 99Food.')
    } finally {
      setChecking(false)
    }
  }

  const boundShops = check?.shops.filter((shop) => shop.bound) ?? []

  return (
    <SectionCard title="99Food" subtitle="Credenciais do aplicativo da Controle Dois na 99Food">
      <div className="flex flex-col gap-4">
        <p className="text-[12px] text-[var(--muted)]">
          App ID e App Secret do aplicativo criado no portal de desenvolvedores da 99Food. É um aplicativo só para toda a
          plataforma: cada loja autoriza esse mesmo aplicativo na tela Loja Online da própria empresa.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <TextField
              key={field.key}
              label={field.label}
              icon={<KeyIcon className="h-4 w-4" />}
              type={field.secret ? 'password' : 'text'}
              value={value[field.key] ?? ''}
              autoComplete={field.secret ? 'new-password' : 'off'}
              spellCheck={false}
              onChange={(event) => onChange({ [field.key]: event.target.value.trim() })}
            />
          ))}
        </div>

        <label
          className={`flex items-start gap-2.5 rounded-xl p-3.5 ${
            value.nnfood_use_test ? 'bg-[var(--amber-100)]' : 'bg-[var(--page)]'
          }`}
        >
          <input
            type="checkbox"
            checked={Boolean(value.nnfood_use_test)}
            onChange={(event) => onChange({ nnfood_use_test: event.target.checked })}
            className="mt-0.5 h-4 w-4 accent-[var(--blue-500)]"
          />
          <span className="text-[13.5px] text-[var(--ink)]">
            <strong>Conectar lojas novas no aplicativo de teste</strong>
            <br />
            <span className="text-[12px] text-[var(--ink-soft)]">
              Vale só para as próximas conexões. As lojas já conectadas continuam no aplicativo em que autorizaram e
              seguem recebendo pedidos.
            </span>
          </span>
        </label>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCheck}
              disabled={checking}
              className="rounded-xl px-4 py-2 text-[13px] font-bold text-[var(--blue-500)] ring-1 ring-[var(--blue-300)] hover:bg-[var(--page)] disabled:opacity-60"
            >
              {checking ? 'Testando…' : 'Testar credenciais salvas'}
            </button>
            <span className="text-[12px] text-[var(--muted)]">Salve antes de testar.</span>
          </div>
          {error && <p className="text-[13px] font-medium text-[var(--red-500)]">{error}</p>}
          {check && (
            <p className={`text-[13px] font-medium ${check.accepted ? 'text-[var(--green-600)]' : 'text-[var(--red-500)]'}`}>
              Ambiente: <strong>{check.mode === 'test' ? 'teste' : 'produção'}</strong>.{' '}
              {!check.configured
                ? 'Nenhuma credencial salva para este ambiente.'
                : check.accepted
                  ? boundShops.length
                    ? `A 99Food aceitou. Lojas autorizadas: ${boundShops.map((shop) => `${shop.name || 'sem nome'} (${shop.shopId})`).join(', ')}.`
                    : 'A 99Food aceitou as credenciais, mas nenhuma loja autorizou este aplicativo ainda.'
                  : check.error}
            </p>
          )}
        </div>

        <label className="flex items-center gap-2.5">
          <input
            type="checkbox"
            checked={Boolean(value.nnfood_webhook_enabled)}
            onChange={(event) => onChange({ nnfood_webhook_enabled: event.target.checked })}
            className="h-4 w-4 accent-[var(--blue-500)]"
          />
          <span className="text-[13.5px] font-semibold text-[var(--ink)]">Ativar recebimento de pedidos</span>
        </label>

        <p className="text-[11.5px] text-[var(--muted)]">
          Endereço de callback para preencher no aplicativo da 99Food:{' '}
          <code>https://api.controledois.com.br/connect/99food/webhook</code>
        </p>
      </div>
    </SectionCard>
  )
}
