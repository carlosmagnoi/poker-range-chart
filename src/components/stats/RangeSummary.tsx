import { useMemo } from 'react'
import { formatNumber, formatPercent } from '../../domain/format'
import { computeStats, toPercent, TOTAL_COMBOS } from '../../domain/stats'
import type { ActionId, Range } from '../../types/strategy'

type StatsInput = Pick<Range, 'hands' | 'reach' | 'unreached'>

/** Tamanho do range em uma linha, para acompanhar a matriz. */
export function RangeSummary({ data, highlights }: { data: StatsInput; highlights?: readonly ActionId[] }) {
  const { range, total } = useMemo(() => computeStats(data, highlights), [data, highlights])
  return (
    <p className="range-summary">
      <strong>{formatPercent(toPercent(range.combos, total))}</strong> {total < TOTAL_COMBOS ? 'do que chega aqui' : 'do total'}, {formatNumber(range.combos)} combinações
    </p>
  )
}
