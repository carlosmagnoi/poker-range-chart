import { routeHref } from '../../config/navigation'
import { SITUATIONS } from '../../config/situations'
import { findScenarioWithData, getSituations } from '../../domain/scenario'
import { describeScenario } from '../../domain/describeScenario'
import { useScenario } from '../../state/ScenarioContext'
import type { RangeSet, Scenario } from '../../types/strategy'

/** Cenário válido sem range cadastrado: avisa e oferece um que tenha. */
export function NoData({ set }: { set: RangeSet }) {
  const { scenario, changeScenario } = useScenario()
  const available =
    findScenarioWithData(set, scenario.situation) ??
    getSituations(set).reduce<Scenario | undefined>((found, id) => found ?? findScenarioWithData(set, id), undefined)
  const other = available && available.situation !== scenario.situation && SITUATIONS[available.situation].label

  return (
    <div className="no-data" role="status">
      <p>
        <strong>Sem dados para este cenário</strong>
        {describeScenario(scenario)} ainda não tem range em {SITUATIONS[scenario.situation].label}.
      </p>
      <a className="button-secondary" href={routeHref('range-editor')}>
        Criar no Range Editor
      </a>
      {available && (
        <button type="button" className="button-secondary" onClick={() => changeScenario(available)}>
          Ver {other && `${other}: `}
          {describeScenario(available)}
        </button>
      )}
    </div>
  )
}
