import { Ban } from 'lucide-react'
import { routeHref } from '../../config/navigation'
import { SITUATIONS } from '../../config/situations'
import { findScenarioWithData, getSituations } from '../../domain/scenario'
import { describeScenario } from '../../domain/describeScenario'
import { describeGame, getGame } from '../../domain/solutionQuery'
import { requestSolution } from '../../services/solutionService'
import { useScenario } from '../../state/ScenarioContext'
import type { RangeSet, Scenario } from '../../types/strategy'

/** Cenário válido sem range: avisa, sem jamais estimar, e oferece um que tenha. */
export function NoData({ set }: { set: RangeSet }) {
  const { scenario, changeScenario } = useScenario()
  const game = getGame(set)
  const answer = game && requestSolution(set, { game, scenario })
  const available =
    findScenarioWithData(set, scenario.situation) ??
    getSituations(set).reduce<Scenario | undefined>((found, id) => found ?? findScenarioWithData(set, id), undefined)
  const other = available && available.situation !== scenario.situation && SITUATIONS[available.situation].label

  return (
    <div className="no-data" role="status">
      <p>
        <strong>
          <Ban size={18} aria-hidden="true" />
          Dados GTO indisponíveis
        </strong>
        {SITUATIONS[scenario.situation].label}, {describeScenario(scenario)}, não tem range em "{set.name}".
        {game && ` Jogo: ${describeGame(game)}.`}
        {answer?.status === 'unavailable' && answer.loadFailed && ' Parte das soluções não pôde ser carregada: recarregue a página.'}
      </p>
      <a className="button-secondary" href={routeHref('range-editor')}>
        Criar range pessoal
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
