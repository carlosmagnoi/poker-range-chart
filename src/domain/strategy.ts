import { ACTION_ORDER } from '../config/actions'
import type { ActionId, HandStrategy, Range } from '../types/strategy'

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

/** As mãos sem estratégia têm motivos diferentes: falta de dados ou nunca chegar à situação. */
export const getMissingLabel = ({ unreached }: Range): string =>
  unreached?.length ? 'Não chega a esta situação' : 'Sem dados'

/** Ações que de fato aparecem no range: base da legenda dinâmica. */
export function getActionsInRange(range: Range): ActionId[] {
  const used = new Set<ActionId>()
  for (const strategy of Object.values(range.hands)) {
    for (const { action } of getShares(strategy)) used.add(action)
  }
  return ACTION_ORDER.filter((action) => used.has(action))
}
