import { useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// Primeiro e último dia do mês em AAAA-MM-DD, no horário local (sem o desvio do toISOString).
function monthRange(year: number, month: number): { start: string; end: string } {
  const pad = (value: number) => String(value).padStart(2, '0')
  const lastDay = new Date(year, month + 1, 0).getDate()
  return { start: `${year}-${pad(month + 1)}-01`, end: `${year}-${pad(month + 1)}-${pad(lastDay)}` }
}

interface MonthFilterBarProps {
  dateFrom: string
  dateTo: string
  // Mês escolhido: primeiro e último dia; clicar de novo no mês ativo limpa ('', '').
  onChange: (dateFrom: string, dateTo: string) => void
}

// Atalho discreto por mês (o mesmo do Contas a Pagar/Receber): um clique preenche o período De/Até
// com o mês inteiro.
export function MonthFilterBar({ dateFrom, dateTo, onChange }: MonthFilterBarProps) {
  const [year, setYear] = useState(() => Number(dateFrom.slice(0, 4)) || new Date().getFullYear())

  return (
    <div className="-mb-2 flex items-center gap-x-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
      <div className="mr-2 flex flex-none items-center gap-0.5">
        <button
          type="button"
          onClick={() => setYear((value) => value - 1)}
          aria-label="Ano anterior"
          className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
        >
          <ChevronLeftIcon className="h-3.5 w-3.5" />
        </button>
        <span className="w-10 text-center text-[12.5px] font-bold text-[var(--ink-soft)]">{year}</span>
        <button
          type="button"
          onClick={() => setYear((value) => value + 1)}
          aria-label="Próximo ano"
          className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
        >
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      {MONTH_LABELS.map((label, month) => {
        const range = monthRange(year, month)
        const active = dateFrom === range.start && dateTo === range.end
        return (
          <button
            key={label}
            type="button"
            onClick={() => (active ? onChange('', '') : onChange(range.start, range.end))}
            className={`flex-none rounded-lg px-2.5 py-1 text-[12.5px] font-semibold transition ${
              active ? 'bg-[var(--blue-500)] text-white' : 'text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
