import { ACTIONS } from '../../config/actions'
import { getActionsInRange } from '../../domain/strategy'
import type { ActionId, Range } from '../../types/strategy'
import { actionColor } from './cellBackground'

/** Mostra apenas as ações presentes no range exibido. */
export function ActionLegend({ range, highlights }: { range: Range; highlights?: readonly ActionId[] }) {
  return (
    <ul className="legend" aria-label="Legenda das ações">
      {getActionsInRange(range).map((action) => (
        <li key={action}>
          <span className="swatch" style={{ background: actionColor(action, highlights) }} />
          {ACTIONS[action].label}
        </li>
      ))}
    </ul>
  )
}
