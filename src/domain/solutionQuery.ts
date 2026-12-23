import { GTO_SPEC } from '../config/gto'
import { FORMATS } from '../config/formats'
import type { RangeSet, Scenario, Solution } from '../types/strategy'
import { formatSize } from './format'
import { getStoredScenario, scenarioKey } from './scenario'

/** Tudo o que, além do cenário, muda uma solução. Dados de jogos diferentes nunca se misturam. */
export type GameConfig = Pick<Solution, 'game' | 'players' | 'model' | 'ante' | 'open' | 'simplified'>

export interface SolutionQuery {
  game: GameConfig
  scenario: Scenario
}

const OFFICIAL_GAME: GameConfig = {
  game: 'mtt',
  players: FORMATS[GTO_SPEC.format].positions.length,
  model: GTO_SPEC.model,
  ante: { type: 'big-blind', amount: GTO_SPEC.ante },
  open: GTO_SPEC.open,
}

export const gameKey = ({ game, players, model, ante, open, simplified }: GameConfig): string =>
  [
    game,
    `${players}p`,
    model,
    ante.type === 'none' ? 'sem-ante' : `${ante.type}-${ante.amount}`,
    open === undefined ? 'so-all-in' : `open-${open}`,
    // Um jogo simplificado nunca responde por uma solução completa.
    ...(simplified ? ['simplificado'] : []),
  ].join('/')

/** Identidade de uma solução: qualquer parâmetro diferente é outra solução. */
export const solutionKey = ({ game, scenario }: SolutionQuery): string =>
  `${gameKey(game)}/${scenarioKey(getStoredScenario(scenario))}`

/** Jogo de um conjunto calculado. Conjuntos pessoais e de exemplo não têm um. */
export function getGame({ id, source, ranges }: RangeSet): GameConfig | undefined {
  if (id === GTO_SPEC.id) return OFFICIAL_GAME
  const solved = [source, ...ranges.map((range) => range.source)].find((item) => item?.kind === 'solver')
  return solved?.kind === 'solver' ? solved.solution : undefined
}

const PAYER = { 'big-blind': 'pago pelo BB', 'per-player': 'por jogador' }

export function describeGame({ game, players, model, ante, open, simplified }: GameConfig): string {
  return [
    `${game === 'mtt' ? 'MTT' : 'cash game'} com ${players} jogadores`,
    model === 'icm' ? 'ICM' : 'Chip EV',
    ante.type === 'none' ? 'sem ante' : `ante de ${formatSize(ante.amount)} BB ${PAYER[ante.type]}`,
    open === undefined ? 'só all-in' : `raise inicial de ${formatSize(open)} BB`,
    ...(simplified ? ['jogo simplificado'] : []),
  ].join(', ')
}
