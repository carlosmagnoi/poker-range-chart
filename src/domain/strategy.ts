import { ACTION_ORDER } from '../config/actions'
import type { ActionId, HandStrategy, Range } from '../types/strategy'
import { MATRIX } from './hands'

export interface ActionShare {
  action: ActionId
  /** Frequência em %. */
  frequency: number
}

/** Ações com frequência acima de zero, da mais agressiva para a mais passiva. */
export function getShares(strategy: HandStrategy | undefined): ActionShare[] {
  if (!strategy) return []
  return ACTION_ORDER.flatMap((action) => {
    const frequency = strategy[action] ?? 0
    return frequency > 0 ? [{ action, frequency }] : []
  })
}

/** Ações que de fato aparecem no range: base da legenda dinâmica. */
export function getActionsInRange(range: Range): ActionId[] {
  const used = new Set<ActionId>()
  for (const strategy of Object.values(range.hands)) {
    for (const { action } of getShares(strategy)) used.add(action)
  }
  return ACTION_ORDER.filter((action) => used.has(action))
}

/** Quanto de cada mão entra no pote, de 0 a 1, na ordem da matriz. Mão sem dados não entra. */
export const getPlayedWeights = (hands: Range['hands']): number[] =>
  MATRIX.map(({ id }) =>
    getShares(hands[id]).reduce((sum, { action, frequency }) => sum + (action === 'fold' ? 0 : frequency / 100), 0),
  )
