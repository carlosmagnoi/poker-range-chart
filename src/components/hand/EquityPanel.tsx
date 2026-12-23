import { useId, useState } from 'react'
import { SITUATIONS } from '../../config/situations'
import { describeScenario } from '../../domain/describeScenario'
import { formatFrequency } from '../../domain/format'
import { isHandId, MATRIX } from '../../domain/hands'
import { getTable, scenarioKey } from '../../domain/scenario'
import { getPlayedWeights } from '../../domain/strategy'
import type { Equity } from '../../engine/protocol'
import { useActiveRange } from '../../hooks/useActiveRange'
import { useEngine } from '../../hooks/useEngine'
import type { HandId } from '../../types/hand'
import type { Range } from '../../types/strategy'
import { SegmentedControl } from '../ui/SegmentedControl'
import { EngineStatus } from './EngineStatus'

const ANY_HAND = 'any'

const describeRange = ({ scenario }: Range) => `${SITUATIONS[scenario.situation].label}: ${describeScenario(scenario)}`

/** Pesos do que foi escolhido: qualquer mão, uma mão ou as mãos jogadas em um range. */
function getWeights(choice: string, ranges: readonly Range[]): number[] {
  const range = ranges.find(({ scenario }) => scenarioKey(scenario) === choice)
  if (range) return getPlayedWeights(range.hands)
  return MATRIX.map(({ id }) => (isHandId(choice) && id !== choice ? 0 : 1))
}

function Result({ equity }: { equity: Equity }) {
  const { win, tie, share, error } = equity
  return (
    <>
      <dl>
        <div>
          <dt>Equity</dt>
          <dd>{formatFrequency(share * 100)}</dd>
        </div>
        <div>
          <dt>Ganha</dt>
          <dd>{formatFrequency(win * 100)}</dd>
        </div>
        <div>
          <dt>Divide o pote</dt>
          <dd>{formatFrequency(tie * 100)}</dd>
        </div>
      </dl>
      <p className="muted">
        {error === 0
          ? 'Valor exato: todas as combinações e todos os bordos.'
          : // 1,96 erro padrão para cada lado: 95% de confiança.
            `Estimativa por sorteio, com margem de ${formatFrequency(error * 196).slice(0, -1)} ponto percentual para mais ou para menos (95% de confiança).`}{' '}
        Considera que todos vão até o river: não é o EV da jogada.
      </p>
    </>
  )
}

/** Equity da mão escolhida. O motor só é carregado quando a pessoa abre. */
export function EquityPanel({ hand }: { hand: HandId }) {
  const { set, scenario } = useActiveRange()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState(ANY_HAND)
  const [wanted, setWanted] = useState(1)
  const selectId = useId()

  const ranges = set.ranges.filter(
    (range) => range.scenario.stack === scenario.stack && getPlayedWeights(range.hands).some((weight) => weight > 0),
  )
  // Ao trocar de stack ou de conjunto, o range escolhido pode deixar de existir.
  const exists = isHandId(chosen) || ranges.some((range) => scenarioKey(range.scenario) === chosen)
  const choice = exists ? chosen : ANY_HAND
  const seats = getTable(set).length - 1
  const opponents = Math.min(wanted, seats)
  const engine = useEngine(open ? { type: 'equity', hand, weights: getWeights(choice, ranges), opponents } : null)

  return (
    <details className="engine-section" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Equity</summary>
      <div className="field">
        <label htmlFor={selectId}>Contra</label>
        <select id={selectId} value={choice} onChange={(event) => setChosen(event.target.value)}>
          <option value={ANY_HAND}>Qualquer mão</option>
          {ranges.length > 0 && (
            <optgroup label={`Mãos jogadas em ${scenario.stack} BB`}>
              {ranges.map((range) => (
                <option key={scenarioKey(range.scenario)} value={scenarioKey(range.scenario)}>
                  {describeRange(range)}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Uma mão">
            {MATRIX.map(({ id }) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
      {seats > 1 && (
        <SegmentedControl
          legend="Quantos"
          value={opponents}
          onChange={setWanted}
          options={Array.from({ length: seats }, (_, i) => ({ value: i + 1, label: String(i + 1) }))}
        />
      )}
      <EngineStatus status={engine.status} />
      {engine.status === 'done' &&
        (engine.answer ? (
          <Result equity={engine.answer} />
        ) : (
          <p className="muted">Situação impossível: as cartas não bastam para todas essas mãos.</p>
        ))}
    </details>
  )
}
