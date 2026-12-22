import { useId } from 'react'
import { POSITIONS } from '../../config/positions'
import { SITUATIONS } from '../../config/situations'
import { STACK_DEPTHS } from '../../config/stacks'
import { getOpponents, getPositions, getSituations, getStacks, getTable } from '../../domain/scenario'
import { useRanges } from '../../state/RangesContext'
import { useScenario } from '../../state/ScenarioContext'
import type { SituationId } from '../../types/strategy'
import { SegmentedControl } from '../ui/SegmentedControl'

export function ScenarioFilters() {
  const { scenario, changeScenario } = useScenario()
  const { set } = useRanges()
  const { situation, position, stack, versus } = scenario
  const selectId = useId()
  const { label, description } = SITUATIONS[situation]
  const positions = getPositions(situation, set)
  const stacks = getStacks(situation, set)
  const opponents = getOpponents(scenario, set)

  return (
    <div className="filters">
      <div className="field">
        <label htmlFor={selectId}>Situação</label>
        <select
          id={selectId}
          value={situation}
          aria-describedby={`${selectId}-help`}
          onChange={(event) => changeScenario({ situation: event.target.value as SituationId })}
        >
          {getSituations(set).map((id) => (
            <option key={id} value={id}>
              {SITUATIONS[id].label}
            </option>
          ))}
        </select>
        <p id={`${selectId}-help`}>{description}</p>
      </div>

      <SegmentedControl
        legend="Posição"
        value={position}
        onChange={(value) => changeScenario({ position: value })}
        options={getTable(set).map((id) => {
          const disabled = !positions.includes(id)
          return {
            value: id,
            label: id,
            disabled,
            title: disabled ? `${POSITIONS[id].name}: não participa de ${label}` : POSITIONS[id].name,
          }
        })}
      />

      {opponents.length > 0 && (
        <SegmentedControl
          legend="Contra"
          value={versus}
          onChange={(value) => changeScenario({ versus: value })}
          options={opponents.map((id) => ({ value: id, label: id, title: POSITIONS[id].name }))}
        />
      )}

      <SegmentedControl
        legend="Stack"
        value={stack}
        onChange={(value) => changeScenario({ stack: value })}
        options={[...new Set([...STACK_DEPTHS, ...stacks])].sort((a, b) => b - a).map((depth) => {
          const disabled = !stacks.includes(depth)
          return {
            value: depth,
            label: String(depth),
            disabled,
            title: disabled ? `${depth} BB: não se aplica a ${label}` : `${depth} big blinds`,
          }
        })}
      />
    </div>
  )
}
