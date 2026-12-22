import { POSITIONS } from '../../config/positions'
import { describeSpot } from '../../domain/describeScenario'
import { SITUATIONS } from '../../config/situations'
import type { Scenario } from '../../types/strategy'

/** Contexto selecionado, visível em todas as áreas. */
export function ScenarioSummary({ scenario }: { scenario: Scenario }) {
  return (
    <dl className="scenario">
      <div>
        <dt>Situação</dt>
        <dd title={SITUATIONS[scenario.situation].description}>{SITUATIONS[scenario.situation].label}</dd>
      </div>
      <div>
        <dt>Posição</dt>
        <dd title={POSITIONS[scenario.position].name}>{describeSpot(scenario)}</dd>
      </div>
      <div>
        <dt>Stack</dt>
        <dd>{scenario.stack} BB</dd>
      </div>
    </dl>
  )
}
