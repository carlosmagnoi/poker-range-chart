import { ACTIONS } from '../../config/actions'
import { formatNumber, formatPercent } from '../../domain/format'
import { type RangeStats, toPercent } from '../../domain/stats'
import type { ActionId } from '../../types/strategy'
import { actionColor } from '../matrix/cellBackground'

interface Props {
  stats: RangeStats
  highlights?: readonly ActionId[]
  missingLabel: string
}

export function ActionTable({ stats: { actions, missing }, highlights, missingLabel }: Props) {
  return (
    <table className="stats-table">
      <thead>
        <tr>
          <th scope="col">Ação</th>
          <th scope="col">Frequência</th>
          <th scope="col">Combinações</th>
          <th scope="col">Tipos de mão</th>
        </tr>
      </thead>
      <tbody>
        {actions.map(({ action, combos, hands }) => (
          <tr key={action}>
            <th scope="row">
              <span className="swatch" style={{ background: actionColor(action, highlights) }} />
              {ACTIONS[action].label}
            </th>
            <td>
              <strong>{formatPercent(toPercent(combos))}</strong>
            </td>
            <td>{formatNumber(combos)}</td>
            <td>{hands}</td>
          </tr>
        ))}
        {missing.hands > 0 && (
          <tr>
            <th scope="row">
              <span className="swatch no-data-fill" />
              {missingLabel}
            </th>
            <td>
              <strong>{formatPercent(toPercent(missing.combos))}</strong>
            </td>
            <td>{formatNumber(missing.combos)}</td>
            <td>{missing.hands}</td>
          </tr>
        )}
      </tbody>
    </table>
  )
}
