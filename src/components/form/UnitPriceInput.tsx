import { useState } from 'react'
import type { ChangeEvent, ClipboardEvent, InputHTMLAttributes } from 'react'
import { hasExtraDecimals, maskedUnitPrice, parseUnitPrice, pasteUnitPrice, typeUnitPrice } from '../../lib/unitPrice'
import type { UnitPriceEdit } from '../../lib/unitPrice'

interface UnitPriceInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode'> {
  value: string
  onChange: (value: string) => void
}

// Valor unitário com mais de 2 casas: funciona como o MoneyInput até a pessoa
// digitar a vírgula; daí em diante as casas decimais são livres.
export function UnitPriceInput({ value, onChange, ...rest }: UnitPriceInputProps) {
  const [text, setText] = useState<string | null>(null)
  const [typedDigits, setTypedDigits] = useState(false)

  const extra = hasExtraDecimals(parseUnitPrice(value) ?? 0)
  const shown = text ?? maskedUnitPrice(value)

  function apply(edit: UnitPriceEdit) {
    setText(edit.text)
    onChange(edit.value)
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const inserted = (event.nativeEvent as InputEvent).data ?? null
    apply(typeUnitPrice(event.target.value, { shown, free: text !== null || extra, typedDigits }, inserted))
    setTypedDigits(true)
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = pasteUnitPrice(event.clipboardData.getData('text'))
    if (!pasted) return
    event.preventDefault()
    apply(pasted)
    setTypedDigits(false)
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      onChange={handleChange}
      onPaste={handlePaste}
      onBlur={() => {
        setText(null)
        setTypedDigits(false)
      }}
    />
  )
}
