import { ACTIONS } from '../../config/actions'
import { formatNumber, formatPercent } from '../../domain/format'
import { type RangeStats, toPercent } from '../../domain/stats'
import type { ActionId } from '../../types/strategy'
import { actionColor } from '../matrix/cellBackground'

interface Props {
  stats: RangeStats
  highlights?: readonly ActionId[]
}

/** As combinações divididas por ação. Cada trecho mostra seus valores ao passar o mouse. */
export function StackedBar({ stats: { total, actions, missing }, highlights }: Props) {
  const segments = [
    ...actions.map(({ action, combos }) => ({
      key: action as string,
      label: ACTIONS[action].label,
      combos,
      background: actionColor(action, highlights),
    })),
    ...(missing.combos > 0
      ? [{ key: 'missing', label: 'Sem dados', combos: missing.combos, background: undefined }]
      : []),
  ]

  return (
    <div className="stacked-bar" aria-hidden="true">
      {segments.map(({ key, label, combos, background }) => (
        <div key={key} style={{ flexGrow: combos }}>
          <span style={{ background }} />
          <p className="bar-tooltip">
            <strong>{formatPercent(toPercent(combos, total))}</strong> {label}
            <br />
            {formatNumber(combos)} combinações
          </p>
        </div>
      ))}
    </div>
  )
}
