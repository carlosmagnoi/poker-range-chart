import { useId, useState } from 'react'
import { FORMAT_ORDER, FORMATS, NAME_SUGGESTIONS } from '../../config/formats'
import type { TableFormat } from '../../types/strategy'
import { Dialog } from '../ui/Dialog'

interface Props {
  title: string
  confirmLabel: string
  initialName?: string
  /** O formato define as posições e só é escolhido na criação. */
  withFormat?: boolean
  checkName: (name: string) => string | null
  onSubmit: (name: string, format: TableFormat) => void
  onClose: () => void
}

export function SetFormDialog({ title, confirmLabel, initialName = '', withFormat, checkName, onSubmit, onClose }: Props) {
  const [name, setName] = useState(initialName)
  const [format, setFormat] = useState<TableFormat>('mtt-6max')
  const [error, setError] = useState<string | null>(null)
  const id = useId()

  const confirm = () => {
    const problem = checkName(name)
    setError(problem)
    if (problem) return false
    onSubmit(name, format)
  }

  return (
    <Dialog title={title} confirmLabel={confirmLabel} onConfirm={confirm} onClose={onClose}>
      <label className="form-field">
        Nome
        <input
          type="text"
          autoFocus
          maxLength={80}
          autoComplete="off"
          list={withFormat ? `${id}-names` : undefined}
          value={name}
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            setName(event.target.value)
            setError(null)
          }}
        />
      </label>
      {withFormat && (
        <datalist id={`${id}-names`}>
          {NAME_SUGGESTIONS.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
      {error && (
        <p className="form-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
      {withFormat && (
        <label className="form-field">
          Formato
          <select value={format} onChange={(event) => setFormat(event.target.value as TableFormat)}>
            {FORMAT_ORDER.map((option) => (
              <option key={option} value={option}>
                {FORMATS[option].label}: {FORMATS[option].positions.length} posições
              </option>
            ))}
          </select>
        </label>
      )}
    </Dialog>
  )
}
