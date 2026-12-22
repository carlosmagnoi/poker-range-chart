import { ACTIONS } from '../../config/actions'
import type { ActionShare } from '../../domain/strategy'

/** Barra única dividida na proporção das frequências. */
export function ActionBar({ shares }: { shares: ActionShare[] }) {
  return (
    <div className="action-bar" aria-hidden="true">
      {shares.map(({ action, frequency }) => (
        <span key={action} style={{ flexGrow: frequency, background: ACTIONS[action].color }} />
      ))}
    </div>
  )
}
