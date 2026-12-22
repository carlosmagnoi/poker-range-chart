import { ArrowRight } from 'lucide-react'
import { NoData } from '../components/filters/NoData'
import { ActionLegend } from '../components/matrix/ActionLegend'
import { MatrixPreview } from '../components/matrix/MatrixPreview'
import { RangeSummary } from '../components/stats/RangeSummary'
import { DataOrigin } from '../components/ui/DataOrigin'
import { routeHref } from '../config/navigation'
import { SITUATIONS } from '../config/situations'
import { describeScenario } from '../domain/describeScenario'
import { COMBOS_PER_KIND, MATRIX } from '../domain/hands'
import { useActiveRange } from '../hooks/useActiveRange'
import type { HandKind } from '../types/hand'

const KINDS: { kind: HandKind; label: string; where: string }[] = [
  { kind: 'suited', label: 'Suited', where: 'acima da diagonal' },
  { kind: 'pair', label: 'Pares', where: 'na diagonal' },
  { kind: 'offsuit', label: 'Offsuit', where: 'abaixo da diagonal' },
]

const ROWS = KINDS.map((item) => {
  const types = MATRIX.filter((cell) => cell.kind === item.kind).length
  return { ...item, types, combos: types * COMBOS_PER_KIND[item.kind] }
})
const TOTAL = ROWS.reduce((sum, row) => sum + row.combos, 0)
const format = (value: number) => value.toLocaleString('pt-BR')

export function DashboardPage() {
  const { set, scenario, range, source, highlights } = useActiveRange()

  return (
    <div className="dashboard">
      <a className="dashboard-matrix" href={routeHref('range-chart')} aria-label="Abrir a matriz no Range Chart">
        <MatrixPreview range={range} highlights={highlights} />
      </a>

      <div className="dashboard-side">
        <h1>{set.name}</h1>
        <p className="dashboard-scenario">
          {SITUATIONS[scenario.situation].label}, {describeScenario(scenario)}
        </p>
        {range ? (
          <>
            <RangeSummary hands={range.hands} highlights={highlights} />
            <ActionLegend range={range} highlights={highlights} />
          </>
        ) : (
          <NoData set={set} />
        )}
        <a className="button" href={routeHref('range-chart')}>
          Abrir Range Chart
          <ArrowRight size={17} aria-hidden="true" />
        </a>
        {range && <DataOrigin range={range} source={source} format={set.format} />}

        <table className="composition">
          <caption>Como ler a matriz</caption>
          <thead>
            <tr>
              <th scope="col">Grupo</th>
              <th scope="col">Tipos de mão</th>
              <th scope="col">Combinações</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(({ kind, label, where, types, combos }) => (
              <tr key={kind}>
                <th scope="row">
                  {label}
                  <small>{where}</small>
                </th>
                <td>{types}</td>
                <td>{format(combos)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td>{MATRIX.length}</td>
              <td>{format(TOTAL)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
