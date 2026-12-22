import { Ban } from 'lucide-react'
import { routeHref } from '../../config/navigation'
import { SITUATIONS } from '../../config/situations'
import { findScenarioWithData } from '../../domain/scenario'
import { describeScenario } from '../../domain/describeScenario'
import { useScenario } from '../../state/ScenarioContext'
import type { RangeSet } from '../../types/strategy'

/** Configuração válida sem dados: avisa, sem jamais estimar, e oferece uma que tenha. */
export function NoData({ set }: { set: RangeSet }) {
  const { scenario, changeScenario } = useScenario()
  const available = findScenarioWithData(set, scenario.situation)

  return (
    <div className="no-data" role="status">
      <p>
        <strong>
          <Ban size={18} aria-hidden="true" />
          DADOS GTO NÃO DISPONÍVEIS PARA ESTA CONFIGURAÇÃO
        </strong>
        {SITUATIONS[scenario.situation].label}, {describeScenario(scenario)}, em "{set.name}".
      </p>
      {available && (
        <button type="button" className="button-secondary" onClick={() => changeScenario(available)}>
          Ver {describeScenario(available)}
        </button>
      )}
      <a className="button-secondary" href={routeHref('range-editor')}>
        Criar range pessoal
      </a>
    </div>
  )
}
