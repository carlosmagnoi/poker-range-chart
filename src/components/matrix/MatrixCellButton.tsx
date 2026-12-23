import { memo } from 'react'
import { ACTIONS } from '../../config/actions'
import { formatFrequency, formatShortFrequency } from '../../domain/format'
import { getShares } from '../../domain/strategy'
import type { MatrixCell } from '../../types/hand'
import type { ActionId, HandStrategy } from '../../types/strategy'
import { cellBackground } from './cellBackground'

interface Props {
  cell: MatrixCell
  strategy: HandStrategy | undefined
  highlights: readonly ActionId[] | undefined
  /** Escreve na célula a frequência das ações em destaque. */
  showFrequency: boolean
  selected: boolean
  /** Só uma célula por vez entra na ordem do Tab; as setas percorrem o resto. */
  focusable: boolean
}

/** Memorizada: ao trocar a seleção, apenas as células afetadas são redesenhadas. */
export const MatrixCellButton = memo(function MatrixCellButton({
  cell,
  strategy,
  highlights,
  showFrequency,
  selected,
  focusable,
}: Props) {
  const shares = getShares(strategy)
  const summary = shares.map(({ action, frequency }) => `${ACTIONS[action].label} ${formatFrequency(frequency)}`).join(', ')
  const relevant = shares.some(({ action }) => (highlights ? highlights.includes(action) : action !== 'fold'))

  const focused = shares.reduce((sum, { action, frequency }) => sum + (highlights?.includes(action) ? frequency : 0), 0)

  return (
    <button
      type="button"
      role="gridcell"
      className="cell"
      data-hand={cell.id}
      data-kind={cell.kind}
      data-state={shares.length === 0 ? 'empty' : relevant ? 'active' : 'muted'}
      aria-selected={selected}
      aria-label={`${cell.id}: ${summary || 'sem dados'}`}
      tabIndex={focusable ? 0 : -1}
      style={{ background: cellBackground(shares, highlights) }}
    >
      {cell.id}
      {showFrequency && shares.length > 0 && <small>{formatShortFrequency(focused)}</small>}
    </button>
  )
})
