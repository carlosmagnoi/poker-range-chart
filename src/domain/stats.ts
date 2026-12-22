import { ACTION_ORDER } from '../config/actions'
import type { HandKind } from '../types/hand'
import type { ActionId, Range } from '../types/strategy'
import { COMBOS_PER_KIND, MATRIX } from './hands'
import { getShares } from './strategy'

export const TOTAL_HANDS = MATRIX.length
export const TOTAL_COMBOS = MATRIX.reduce((total, { kind }) => total + COMBOS_PER_KIND[kind], 0)

export interface Tally {
  /** Tipos de mão que aparecem ao menos uma vez, de 169. */
  hands: number
  /** Combinações ponderadas pela frequência e por quanto a mão chega à situação. */
  combos: number
}

export interface GroupStats extends Tally {
  kind: HandKind
  totalHands: number
  totalCombos: number
}

export interface RangeStats {
  /** Combinações que chegam à situação: 1.326, menos quando parte das mãos ficou pelo caminho. */
  total: number
  /** Mãos jogadas: qualquer ação que não seja fold ou, em uma visão, as ações destacadas. */
  range: Tally & { alwaysHands: number }
  actions: (Tally & { action: ActionId })[]
  groups: GroupStats[]
  /** Mãos sem estratégia definida. Não contam como fold. */
  missing: Tally
}

const KINDS: readonly HandKind[] = ['pair', 'suited', 'offsuit']

/** AKs com 80% de raise soma 1 tipo de mão e 4 × 0,8 = 3,2 combinações em raise. */
export function computeStats(
  { hands, reach, unreached }: Pick<Range, 'hands' | 'reach' | 'unreached'>,
  highlights?: readonly ActionId[],
): RangeStats {
  const absent = new Set(unreached)
  let total = 0
  const counts = (action: ActionId) => (highlights ? highlights.includes(action) : action !== 'fold')
  const actions = new Map<ActionId, Tally>()
  const range = { hands: 0, combos: 0, alwaysHands: 0 }
  const missing: Tally = { hands: 0, combos: 0 }
  const groups = new Map(
    KINDS.map((kind): [HandKind, GroupStats] => [kind, { kind, hands: 0, combos: 0, totalHands: 0, totalCombos: 0 }]),
  )

  for (const { id, kind } of MATRIX) {
    if (absent.has(id)) continue
    const combos = COMBOS_PER_KIND[kind] * (reach?.[id] ?? 1)
    total += combos
    const group = groups.get(kind)!
    group.totalHands += 1
    group.totalCombos += combos

    const shares = getShares(hands[id])
    if (shares.length === 0) {
      missing.hands += 1
      missing.combos += combos
      continue
    }
    let played = 0
    for (const { action, frequency } of shares) {
      const tally = actions.get(action) ?? { hands: 0, combos: 0 }
      actions.set(action, { hands: tally.hands + 1, combos: tally.combos + (combos * frequency) / 100 })
      if (counts(action)) played += frequency
    }
    if (played === 0) continue
    const weighted = (combos * played) / 100
    range.hands += 1
    range.combos += weighted
    if (played > 99.99) range.alwaysHands += 1
    group.hands += 1
    group.combos += weighted
  }

  return {
    total,
    range,
    missing,
    groups: [...groups.values()],
    actions: ACTION_ORDER.flatMap((action) => {
      const tally = actions.get(action)
      return tally ? [{ action, ...tally }] : []
    }),
  }
}

/** Parte do total, em %. */
export const toPercent = (combos: number, total: number): number => total === 0 ? 0 : (combos / total) * 100
