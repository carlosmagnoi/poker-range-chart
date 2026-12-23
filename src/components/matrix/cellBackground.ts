import { ACTIONS } from '../../config/actions'
import type { ActionShare } from '../../domain/strategy'
import type { ActionId } from '../../types/strategy'

/** Cor da ação, atenuada quando a visão destaca outras. O fold só ganha cor quando é o destaque. */
export function actionColor(action: ActionId, highlights?: readonly ActionId[]): string {
  const { color } = ACTIONS[action]
  if (action === 'fold' && highlights?.includes('fold')) return 'var(--action-fold-focus)'
  if (!highlights || highlights.includes(action) || action === 'fold') return color
  return `color-mix(in srgb, ${color} 32%, var(--action-fold))`
}

/** Divide a célula em faixas verticais proporcionais à frequência de cada ação. */
export function cellBackground(shares: ActionShare[], highlights?: readonly ActionId[]): string | undefined {
  if (shares.length === 0) return undefined
  if (shares.length === 1) return actionColor(shares[0].action, highlights)
  let start = 0
  const stops = shares.map(({ action, frequency }) => {
    const end = start + frequency
    const stop = `${actionColor(action, highlights)} ${start}% ${end}%`
    start = end
    return stop
  })
  return `linear-gradient(to right, ${stops.join(', ')})`
}
