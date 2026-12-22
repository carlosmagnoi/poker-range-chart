import type { RangeSet, Solution } from '../../types/strategy'
import { formatNumber } from '../format'
import { createSet } from '../library'
import { parseRangeSet } from '../rangeSchema'
import type { Conversion } from './convertTree'

/** Tamanhos de fato usados na árvore, lidos das próprias decisões. */
export function describeSizes({ ranges }: Pick<Conversion, 'ranges'>): string {
  const groups = [
    { label: 'Open', action: 'raise' },
    { label: '3-Bet', action: '3bet' },
    { label: '4-Bet', action: '4bet' },
  ] as const
  return groups
    .flatMap(({ label, action }) => {
      const sizes = ranges.flatMap((range) => range.sizes?.[action] ?? [])
      if (sizes.length === 0) return []
      const [min, max] = [Math.min(...sizes), Math.max(...sizes)]
      return [`${label} ${formatNumber(min)}${max > min ? ` a ${formatNumber(max)}` : ''} BB`]
    })
    .join('; ')
}

/** Monta o conjunto e o submete às mesmas verificações de qualquer arquivo. */
export function buildSolverSet(name: string, { format, ranges }: Conversion, solution: Solution): RangeSet {
  if (ranges.length === 0) throw new Error('nenhuma decisão da árvore pôde ser usada')
  const label = `${solution.solver}, ${solution.stack} BB`
  return parseRangeSet({ ...createSet(name, format), source: { kind: 'solver', label, solution }, ranges })
}
