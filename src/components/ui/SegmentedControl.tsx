import { useId } from 'react'

export interface SegmentOption<T> {
  value: T
  label: string
  title?: string
  disabled?: boolean
}

interface Props<T> {
  legend: string
  options: SegmentOption<T>[]
  value: T | undefined
  onChange: (value: T) => void
}

/** Escolha única entre poucas opções, com rádios nativos por baixo. */
export function SegmentedControl<T extends string | number>({ legend, options, value, onChange }: Props<T>) {
  const name = useId()
  return (
    <fieldset className="segmented">
      <legend>{legend}</legend>
      <div data-wrap={options.length > 6 || undefined}>
        {options.map((option) => (
          <label key={option.value} title={option.title}>
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
