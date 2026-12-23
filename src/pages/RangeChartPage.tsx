import { useState } from 'react'
import { NoData } from '../components/filters/NoData'
import { ScenarioFilters } from '../components/filters/ScenarioFilters'
import { HandDetails } from '../components/hand/HandDetails'
import { ActionLegend } from '../components/matrix/ActionLegend'
import { handFromEvent } from '../components/matrix/handFromEvent'
import { HandMatrix } from '../components/matrix/HandMatrix'
import { RangeSummary } from '../components/stats/RangeSummary'
import { DataOrigin, StatusTag } from '../components/ui/DataOrigin'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { ACTION_ORDER, ACTIONS } from '../config/actions'
import { getDataStatus } from '../domain/dataStatus'
import { getActionsInRange } from '../domain/strategy'
import { useActiveRange } from '../hooks/useActiveRange'
import type { HandId } from '../types/hand'
import type { ActionId } from '../types/strategy'

/** Uma lista fixa por ação, para as células memorizadas não serem redesenhadas à toa. */
const FOCUS = Object.fromEntries(ACTION_ORDER.map((action) => [action, [action]])) as Record<ActionId, ActionId[]>

export function RangeChartPage() {
  const { set, range, source, highlights: situationHighlights } = useActiveRange()
  const [selected, setSelected] = useState<HandId | null>(null)
  const [view, setView] = useState<ActionId | 'all'>('all')
  const actions = range ? getActionsInRange(range) : []
  // A escolha fica guardada, mas só vale onde a ação existe.
  const focus = actions.find((action) => action === view)
  const highlights = focus ? FOCUS[focus] : situationHighlights
  const status = getDataStatus(range, source)

  return (
    <div className="chart">
      <h1 className="visually-hidden">Range Chart</h1>
      <div className="chart-stage">
        <HandMatrix
          hands={range?.hands}
          highlights={highlights}
          showFrequency={focus !== undefined}
          selection={new Set(selected ? [selected] : [])}
          active={selected ?? 'AA'}
          onMove={setSelected}
          onClick={(event) => {
            const hand = handFromEvent(event)
            if (hand) setSelected(hand)
          }}
        />
      </div>
      <aside className="chart-panel">
        <ScenarioFilters />
        {actions.length > 1 && (
          <SegmentedControl
            legend="Ver"
            value={focus ?? 'all'}
            onChange={setView}
            options={[
              { value: 'all', label: 'Todas', title: 'Todas as ações' },
              ...actions.map((action) => ({ value: action, label: ACTIONS[action].label, title: `Só ${ACTIONS[action].label}` })),
            ]}
          />
        )}
        {range && <RangeSummary hands={range.hands} highlights={highlights} />}
        {range ? (
          <div className="legend-row">
            <ActionLegend range={range} highlights={highlights} />
            {status !== 'unavailable' && <StatusTag status={status} />}
          </div>
        ) : (
          <NoData set={set} />
        )}
        {!range ? null : selected ? (
          <HandDetails hand={selected} strategy={range.hands[selected]} sizes={range.sizes} unreached={range.unreached?.includes(selected)} />
        ) : (
          <p className="chart-hint">Escolha uma mão na matriz para ver a estratégia e as combinações.</p>
        )}
        {range && <DataOrigin range={range} source={source} format={set.format} showTag={false} />}
      </aside>
    </div>
  )
}
