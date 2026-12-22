import { formatNumber, formatPercent } from '../../domain/format'
import { type GroupStats, toPercent } from '../../domain/stats'
import type { HandKind } from '../../types/hand'

const LABELS: Record<HandKind, string> = { pair: 'Pares', suited: 'Suited', offsuit: 'Offsuit' }

/** Quanto de cada grupo entra no range. */
export function GroupTable({ groups }: { groups: GroupStats[] }) {
  return (
    <table className="stats-table">
      <thead>
        <tr>
          <th scope="col">Grupo</th>
          <th scope="col">Do grupo</th>
          <th scope="col">Combinações</th>
          <th scope="col">Tipos de mão</th>
        </tr>
      </thead>
      <tbody>
        {groups.map(({ kind, combos, hands, totalCombos, totalHands }) => (
          <tr key={kind}>
            <th scope="row">{LABELS[kind]}</th>
            <td>
              <strong>{formatPercent(toPercent(combos, totalCombos))}</strong>
            </td>
            <td>
              {formatNumber(combos)} <small>de {formatNumber(totalCombos)}</small>
            </td>
            <td>
              {hands} <small>de {totalHands}</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
