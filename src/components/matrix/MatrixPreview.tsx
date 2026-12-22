import { memo } from 'react'
import { MATRIX } from '../../domain/hands'
import { getShares } from '../../domain/strategy'
import type { ActionId, Range } from '../../types/strategy'
import { cellBackground } from './cellBackground'

interface Props {
  range: Range | undefined
  highlights?: readonly ActionId[]
}

/** Miniatura decorativa da matriz, sem interação por célula. */
export const MatrixPreview = memo(function MatrixPreview({ range, highlights }: Props) {
  return (
    <span className="matrix-preview" aria-hidden="true">
      {MATRIX.map(({ id }) => {
        const shares = getShares(range?.hands[id])
        return (
          <span
            key={id}
            data-active={shares.some(({ action }) => (highlights ? highlights.includes(action) : action !== 'fold'))}
            style={{ background: cellBackground(shares, highlights) }}
          >
            {id}
          </span>
        )
      })}
    </span>
  )
})
