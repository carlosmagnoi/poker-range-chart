import { FORMATS } from '../config/formats'
import { POSITION_ORDER } from '../config/positions'
import { SITUATION_ORDER, SITUATIONS, type Spot } from '../config/situations'
import { STACK_DEPTHS } from '../config/stacks'
import type { ActionId, PositionId, RangeSet, Scenario, SituationId, StackDepth } from '../types/strategy'

/** Identificador único do cenário: impede misturar situações, posições ou stacks. */
export function scenarioKey({ situation, position, stack, versus }: Scenario): string {
  return [situation, position, `${stack}bb`, ...(versus ? [`vs-${versus}`] : [])].join('/')
}

const getSpot = ({ situation, position }: Pick<Scenario, 'situation' | 'position'>): Spot | undefined =>
  SITUATIONS[situation].spots[position]

export function getActions(scenario: Scenario): readonly ActionId[] {
  return getSpot(scenario)?.actions ?? SITUATIONS[scenario.situation].actions
}

/** Posições da mesa: as do formato do conjunto ou, sem conjunto, todas. */
export const getTable = (set?: RangeSet): readonly PositionId[] => (set ? FORMATS[set.format].positions : POSITION_ORDER)

/** Profundidades da configuração e as que só existem nos ranges do conjunto. */
export function getStacks(situation: SituationId, set?: RangeSet): StackDepth[] {
  const { stacks = STACK_DEPTHS, highlights } = SITUATIONS[situation]
  const inSet = (set?.ranges ?? []).filter(({ scenario }) =>
    highlights
      ? scenarioKey(getStoredScenario({ ...scenario, situation })) === scenarioKey(scenario)
      : scenario.situation === situation,
  )
  return [...new Set([...stacks, ...inSet.map(({ scenario }) => scenario.stack)])].sort((a, b) => b - a)
}

/** Quem participa da situação nesta mesa. Sem nenhum oponente possível, a posição fica de fora. */
export function getPositions(situation: SituationId, set?: RangeSet): PositionId[] {
  const { spots, formats } = SITUATIONS[situation]
  if (set && formats && !formats.includes(set.format)) return []
  const table = getTable(set)
  return table.filter((position) => {
    const spot = spots[position]
    return spot && (!spot.versus || spot.versus.some((id) => table.includes(id)))
  })
}

/** Situações que existem na mesa. Em 3-Max, por exemplo, ninguém enfrenta um raise fora dos blinds. */
export const getSituations = (set?: RangeSet): SituationId[] =>
  SITUATION_ORDER.filter((id) => getPositions(id, set).length > 0)

export const getOpponents = (scenario: Pick<Scenario, 'situation' | 'position'>, set?: RangeSet): PositionId[] =>
  getTable(set).filter((position) => getSpot(scenario)?.versus?.includes(position))

/** Todas as posições da situação, com seus oponentes, no stack do cenário dado. */
export function getSpots({ situation, stack }: Pick<Scenario, 'situation' | 'stack'>, set?: RangeSet): Scenario[] {
  return getPositions(situation, set).flatMap((position): Scenario[] => {
    const opponents = getOpponents({ situation, position }, set)
    return opponents.length
      ? opponents.map((versus) => ({ situation, position, stack, versus }))
      : [{ situation, position, stack }]
  })
}

/** Posição e oponente fazem sentido juntos nesta situação? */
export function isPlayable(scenario: Scenario): boolean {
  const spot = getSpot(scenario)
  if (!spot) return false
  if (!spot.versus) return scenario.versus === undefined
  return scenario.versus !== undefined && spot.versus.includes(scenario.versus)
}

/**
 * Transforma qualquer escolha em um cenário válido, preservando o que for possível.
 * O que deixou de existir vai para a opção mais próxima do fim da mesa.
 */
export function normalizeScenario({ position, stack, versus, ...chosen }: Scenario, set?: RangeSet): Scenario {
  const situations = getSituations(set)
  const situation = situations.includes(chosen.situation) ? chosen.situation : situations[0]
  const positions = getPositions(situation, set)
  const stacks = getStacks(situation, set)
  const nextPosition = positions.includes(position) ? position : positions[positions.length - 1]
  const opponents = getOpponents({ situation, position: nextPosition }, set)
  const nextVersus = versus && opponents.includes(versus) ? versus : opponents[opponents.length - 1]
  return {
    situation,
    position: nextPosition,
    stack: stacks.includes(stack) ? stack : stacks[0],
    ...(nextVersus ? { versus: nextVersus } : {}),
  }
}

/** Cenário onde os dados estão guardados. Só difere nas situações que são uma visão de outras. */
export function getStoredScenario(scenario: Scenario): Scenario {
  const { highlights } = SITUATIONS[scenario.situation]
  if (!highlights) return scenario
  const situation = SITUATION_ORDER.find((id) => {
    const candidate = { ...scenario, situation: id }
    return !SITUATIONS[id].highlights && isPlayable(candidate) && highlights.every((a) => getActions(candidate).includes(a))
  })
  return situation ? { ...scenario, situation } : scenario
}

/** Primeiro cenário com dados na situação pedida. */
export function findScenarioWithData(set: RangeSet, situation: SituationId): Scenario | undefined {
  return set.ranges
    .filter(({ hands }) => Object.keys(hands).length > 0)
    .map(({ scenario }) => ({ stored: scenarioKey(scenario), view: { ...scenario, situation } }))
    .find(({ stored, view }) => isPlayable(view) && scenarioKey(getStoredScenario(view)) === stored)?.view
}
