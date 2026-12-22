import { NoData } from '../components/filters/NoData'
import { ScenarioFilters } from '../components/filters/ScenarioFilters'
import { ActionTable } from '../components/stats/ActionTable'
import { GroupTable } from '../components/stats/GroupTable'
import { SpotComparison } from '../components/stats/SpotComparison'
import { StackedBar } from '../components/stats/StackedBar'
import { DataOrigin } from '../components/ui/DataOrigin'
import { SITUATIONS } from '../config/situations'
import { describeScenario } from '../domain/describeScenario'
import { formatNumber, formatPercent } from '../domain/format'
import { computeStats, toPercent, TOTAL_COMBOS, TOTAL_HANDS } from '../domain/stats'
import { getMissingLabel } from '../domain/strategy'
import { useActiveRange } from '../hooks/useActiveRange'

export function StatsPage() {
  const { set, scenario, range, source, highlights } = useActiveRange()
  const stats = range && computeStats(range.hands, highlights)

  return (
    <div className="stats">
      <header>
        <h1>Estatísticas</h1>
        <p className="muted">
          {set.name}: {SITUATIONS[scenario.situation].label}, {describeScenario(scenario)}
        </p>
      </header>
      <aside>
        <ScenarioFilters />
        {range && <DataOrigin range={range} source={source} format={set.format} />}
      </aside>

      <div className="stats-main">
        {range && stats ? (
          <>
            <section aria-label="Tamanho do range">
              <dl className="headline">
                <div>
                  <dt>{highlights ? '3-bet e all-in' : 'Range total'}</dt>
                  <dd>{formatPercent(toPercent(stats.range.combos))}</dd>
                </div>
                <div>
                  <dt>Combinações</dt>
                  <dd>
                    {formatNumber(stats.range.combos)} <small>de {formatNumber(TOTAL_COMBOS)}</small>
                  </dd>
                </div>
                <div>
                  <dt>Tipos de mão</dt>
                  <dd>
                    {stats.range.hands} <small>de {TOTAL_HANDS}</small>
                  </dd>
                </div>
              </dl>
              <p className="muted">
                {stats.range.alwaysHands} {stats.range.alwaysHands === 1 ? 'tipo de mão entra' : 'tipos de mão entram'} sempre e{' '}
                {stats.range.hands - stats.range.alwaysHands} só em parte das vezes. As combinações consideram essa frequência.
              </p>
            </section>
            <section>
              <h2>Frequência das ações</h2>
              <StackedBar stats={stats} highlights={highlights} missingLabel={getMissingLabel(range)} />
              <ActionTable stats={stats} highlights={highlights} missingLabel={getMissingLabel(range)} />
              <p className="muted">Um tipo de mão com frequências divididas conta em cada uma das suas ações.</p>
            </section>
            <section>
              <h2>Composição do range</h2>
              <GroupTable groups={stats.groups} />
            </section>
          </>
        ) : (
          <NoData set={set} />
        )}
        <section>
          <h2>Comparação entre posições em {scenario.stack} BB</h2>
          <SpotComparison set={set} highlights={highlights} />
        </section>
      </div>
    </div>
  )
}
