import { useState } from 'react'
import { NoData } from '../components/filters/NoData'
import { ScenarioFilters } from '../components/filters/ScenarioFilters'
import { HandDetails } from '../components/hand/HandDetails'
import { ActionLegend } from '../components/matrix/ActionLegend'
import { handFromEvent } from '../components/matrix/handFromEvent'
import { HandMatrix } from '../components/matrix/HandMatrix'
import { RangeSummary } from '../components/stats/RangeSummary'
import { DataOrigin, StatusTag } from '../components/ui/DataOrigin'
import { useActiveRange } from '../hooks/useActiveRange'
import type { HandId } from '../types/hand'

export function RangeChartPage() {
  const { set, range, source, status, highlights } = useActiveRange()
  const [selected, setSelected] = useState<HandId | null>(null)

  return (
    <div className="chart">
      <h1 className="visually-hidden">Range Chart</h1>
      <div className="chart-stage">
        <HandMatrix
          hands={range?.hands}
          unreached={range?.unreached}
          highlights={highlights}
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
          <HandDetails hand={selected} range={range} />
        ) : (
          <p className="chart-hint">Escolha uma mão na matriz para ver a estratégia e as combinações.</p>
        )}
        {range && <DataOrigin range={range} source={source} format={set.format} />}
      </aside>
    </div>
  )
}
