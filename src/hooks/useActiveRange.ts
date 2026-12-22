import { SITUATIONS } from '../config/situations'
import { findRange } from '../services/rangeRepository'
import { useRanges } from '../state/RangesContext'
import { useScenario } from '../state/ScenarioContext'

/** Range gravado do contexto selecionado. `range` fica indefinido quando não há dados. */
export function useActiveRange() {
  const { scenario } = useScenario()
  const { set } = useRanges()
  const found = findRange(set, scenario)
  const range = found && Object.keys(found.hands).length > 0 ? found : undefined
  return {
    set,
    scenario,
    range,
    source: range?.source ?? set.source,
    highlights: SITUATIONS[scenario.situation].highlights,
  }
}
