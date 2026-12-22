import { memo } from 'react'
import { ACTIONS } from '../../config/actions'
import { getShares } from '../../domain/strategy'
import type { MatrixCell } from '../../types/hand'
import type { ActionId, HandStrategy } from '../../types/strategy'
import { cellBackground } from './cellBackground'

interface Props {
  cell: MatrixCell
  strategy: HandStrategy | undefined
  highlights: readonly ActionId[] | undefined
  selected: boolean
  /** Só uma célula por vez entra na ordem do Tab; as setas percorrem o resto. */
  focusable: boolean
}

/** Memorizada: ao trocar a seleção, apenas as células afetadas são redesenhadas. */
export const MatrixCellButton = memo(function MatrixCellButton({ cell, strategy, highlights, selected, focusable }: Props) {
  const shares = getShares(strategy)
  const summary = shares.map(({ action, frequency }) => `${ACTIONS[action].label} ${frequency}%`).join(', ')
  const relevant = shares.some(({ action }) => (highlights ? highlights.includes(action) : action !== 'fold'))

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
    </button>
  )
})
