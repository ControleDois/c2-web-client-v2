import { useCallback, useEffect, useState } from 'react'
import {
  fetchIbsCbsClasses,
  ibsCbsRateLabel,
  searchIbsCbsClasses,
  type IbsCbsClass,
  type IbsCbsDocument,
} from '../../lib/ibsCbs'
import { SearchSelectField } from './SearchSelectField'

interface IbsCbsClassFieldProps {
  token: string
  value: string | null | undefined
  onChange: (code: string | null) => void
  documents: IbsCbsDocument[]
  placeholder: string
}

export function IbsCbsClassField({ token, value, onChange, documents, placeholder }: IbsCbsClassFieldProps) {
  const [selected, setSelected] = useState<IbsCbsClass | null>(null)
  const documentKey = documents.join()

  useEffect(() => {
    if (!value) return
    let cancelled = false
    fetchIbsCbsClasses(token)
      .then((classes) => {
        if (!cancelled) setSelected(classes.find((item) => item.codigo === value) ?? null)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [token, value])

  const search = useCallback(
    (query: string) =>
      fetchIbsCbsClasses(token)
        .then((classes) => searchIbsCbsClasses(classes, query, documentKey.split(',') as IbsCbsDocument[]))
        .catch(() => []),
    [token, documentKey]
  )

  const current = selected?.codigo === value ? selected : null

  return (
    <SearchSelectField
      label="Classificação do IBS e da CBS (cClassTrib)"
      placeholder={placeholder}
      selectedLabel={value ? (current ? `${value} - ${current.descricao}` : value) : null}
      selectedSubLabel={current ? ibsCbsRateLabel(current) : undefined}
      onSearch={search}
      getOptionLabel={(item: IbsCbsClass) => `${item.codigo} - ${item.descricao}`}
      getOptionSubLabel={ibsCbsRateLabel}
      onSelect={(item: IbsCbsClass) => onChange(item.codigo)}
      onClear={() => onChange(null)}
    />
  )
}
