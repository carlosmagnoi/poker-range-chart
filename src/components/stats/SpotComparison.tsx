import { describeSpot } from '../../domain/describeScenario'
import { formatPercent } from '../../domain/format'
import { getSpots, scenarioKey } from '../../domain/scenario'
import { computeStats, toPercent } from '../../domain/stats'
import { getMissingLabel } from '../../domain/strategy'
import { findRange } from '../../services/rangeRepository'
import { useScenario } from '../../state/ScenarioContext'
import type { ActionId, RangeSet } from '../../types/strategy'
import { StackedBar } from './StackedBar'

/** Todas as posições da situação, no mesmo stack. Clicar em uma delas a seleciona. */
export function SpotComparison({ set, highlights }: { set: RangeSet; highlights?: readonly ActionId[] }) {
  const { scenario, changeScenario } = useScenario()
  const current = scenarioKey(scenario)
  const rows = getSpots(scenario, set).map((spot) => {
    const range = findRange(set, spot)
    return range && Object.keys(range.hands).length > 0
      ? { spot, stats: computeStats(range.hands, highlights), missingLabel: getMissingLabel(range) }
      : { spot, stats: null, missingLabel: '' }
  })
  const empty = rows.filter(({ stats }) => !stats).length

  return (
    <>
      <ul className="comparison">
        {rows.map(({ spot, stats, missingLabel }) =>
          stats ? (
            <li key={scenarioKey(spot)}>
              <button
                type="button"
                aria-pressed={scenarioKey(spot) === current}
                aria-label={`${describeSpot(spot)}: ${formatPercent(toPercent(stats.range.combos))}`}
                onClick={() => changeScenario(spot)}
              >
                {describeSpot(spot)}
              </button>
              <StackedBar stats={stats} highlights={highlights} missingLabel={missingLabel} />
              <strong>{formatPercent(toPercent(stats.range.combos))}</strong>
            </li>
          ) : null,
        )}
      </ul>
      {empty > 0 && (
        <p className="muted">
          {empty === 1 ? '1 posição não aparece porque ainda não tem' : `${empty} posições não aparecem porque ainda não têm`}{' '}
          dados em {scenario.stack} BB.
        </p>
      )}
    </>
  )
}
