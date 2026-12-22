import type { ActionId } from '../types/strategy'

export interface ActionConfig {
  label: string
  /** Variável CSS definida em styles/tokens.css. */
  color: string
}

export const ACTIONS: Record<ActionId, ActionConfig> = {
  allin: { label: 'All-in', color: 'var(--action-allin)' },
  '4bet': { label: '4-Bet', color: 'var(--action-4bet)' },
  '3bet': { label: '3-Bet', color: 'var(--action-3bet)' },
  raise: { label: 'Raise', color: 'var(--action-raise)' },
  call: { label: 'Call', color: 'var(--action-call)' },
  limp: { label: 'Limp', color: 'var(--action-limp)' },
  fold: { label: 'Fold', color: 'var(--action-fold)' },
}

/** Da mais agressiva para a mais passiva: ordem das cores na célula e na legenda. */
export const ACTION_ORDER: readonly ActionId[] = ['allin', '4bet', '3bet', 'raise', 'call', 'limp', 'fold']
