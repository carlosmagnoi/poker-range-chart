import { useState } from 'react'
import { NoData } from '../components/filters/NoData'
import { ScenarioFilters } from '../components/filters/ScenarioFilters'
import { HandDetails } from '../components/hand/HandDetails'
import { ActionLegend } from '../components/matrix/ActionLegend'
import { handFromEvent } from '../components/matrix/handFromEvent'
import { HandMatrix } from '../components/matrix/HandMatrix'
import { RangeSummary } from '../components/stats/RangeSummary'
import { SourceNotice } from '../components/ui/SourceNotice'
import { useActiveRange } from '../hooks/useActiveRange'
import type { HandId } from '../types/hand'

export function RangeChartPage() {
  const { set, range, source, highlights } = useActiveRange()
  const [selected, setSelected] = useState<HandId | null>(null)

  return (
    <div className="chart">
      <h1 className="visually-hidden">Range Chart</h1>
      <div className="chart-stage">
        <HandMatrix
          hands={range?.hands}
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
            <span className="source-tag" data-kind={source.kind}>{source.kind === 'demo' ? 'Exemplo' : source.label}</span>
          </div>
        ) : (
          <NoData set={set} />
        )}
        {!range ? null : selected ? (
          <HandDetails hand={selected} strategy={range.hands[selected]} />
        ) : (
          <p className="chart-hint">Escolha uma mão na matriz para ver a estratégia e as combinações.</p>
        )}
        {range && <SourceNotice source={source} />}
      </aside>
    </div>
  )
}
