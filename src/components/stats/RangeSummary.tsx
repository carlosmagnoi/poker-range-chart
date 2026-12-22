import { useMemo } from 'react'
import { formatNumber, formatPercent } from '../../domain/format'
import { computeStats, toPercent } from '../../domain/stats'
import type { ActionId, Range } from '../../types/strategy'

/** Tamanho do range em uma linha, para acompanhar a matriz. */
export function RangeSummary({ hands, highlights }: { hands: Range['hands']; highlights?: readonly ActionId[] }) {
  const { range } = useMemo(() => computeStats(hands, highlights), [hands, highlights])
  return (
    <p className="range-summary">
      <strong>{formatPercent(toPercent(range.combos))}</strong> do total, {formatNumber(range.combos)} combinações
    </p>
  )
}
