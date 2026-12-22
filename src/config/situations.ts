import type { ActionId, PositionId, SituationId, StackDepth, TableFormat } from '../types/strategy'
import { POSITION_ORDER } from './positions'

/** O que uma posição enfrenta dentro de uma situação. */
export interface Spot {
  /** Oponentes possíveis. Ausente quando a situação não depende de oponente. */
  versus?: readonly PositionId[]
  /** Substitui as ações gerais da situação. */
  actions?: readonly ActionId[]
}

export interface SituationConfig {
  label: string
  description: string
  /** Ações que existem nesta situação. Qualquer outra é rejeitada na validação. */
  actions: readonly ActionId[]
  /** Posições que participam. As ausentes ficam desabilitadas no filtro. */
  spots: Partial<Record<PositionId, Spot>>
  /** Limita as profundidades oferecidas no filtro. */
  stacks?: readonly StackDepth[]
  /**
   * Presente quando a situação não guarda ranges próprios: ela destaca
   * estas ações nos ranges das situações que a contêm.
   */
  highlights?: readonly ActionId[]
  /** Presente quando a situação só existe em alguns formatos de mesa. */
  formats?: readonly TableFormat[]
}

type Spots = SituationConfig['spots']

// As tabelas cobrem a mesa de 9 lugares. O formato do conjunto filtra as posições que existem nele.
const BEFORE_BLINDS = POSITION_ORDER.slice(0, -2)

const spotsFor = (positions: readonly PositionId[], getSpot: (position: PositionId) => Spot): Spots =>
  Object.fromEntries(positions.map((position) => [position, getSpot(position)]))

/** Quem abre o pote: todos menos o BB. */
const OPENERS = spotsFor(POSITION_ORDER.slice(0, -1), () => ({}))

/** Fora dos blinds, contra o raise de quem age antes. */
const AGAINST_EARLIER = spotsFor(BEFORE_BLINDS.slice(1), (position) => ({
  versus: BEFORE_BLINDS.slice(0, BEFORE_BLINDS.indexOf(position)),
}))

/** Quem abriu, contra o 3-bet de quem age depois. */
const AGAINST_LATER = spotsFor(BEFORE_BLINDS, (position) => ({
  versus: POSITION_ORDER.slice(POSITION_ORDER.indexOf(position) + 1),
}))

/** Qualquer posição, contra o all-in de quem age antes. */
const AGAINST_ALLIN = spotsFor(POSITION_ORDER.slice(1), (position) => ({
  versus: POSITION_ORDER.slice(0, POSITION_ORDER.indexOf(position)),
}))

export const SITUATIONS: Record<SituationId, SituationConfig> = {
  rfi: {
    label: 'RFI',
    description: 'Ninguém entrou no pote antes de você. O BB não participa: ele vence se todos desistem.',
    actions: ['allin', 'raise', 'limp', 'fold'],
    spots: OPENERS,
  },
  'facing-raise': {
    label: 'Facing Raise',
    description: 'Um oponente abriu com raise e você está fora dos blinds.',
    actions: ['allin', '3bet', 'call', 'fold'],
    spots: AGAINST_EARLIER,
  },
  'facing-3bet': {
    label: 'Facing 3-Bet',
    description: 'Você abriu com raise e recebeu um 3-bet.',
    actions: ['allin', '4bet', 'call', 'fold'],
    spots: AGAINST_LATER,
  },
  '3bet': {
    label: '3-Bet',
    description: 'Destaca o 3-bet e o all-in nos ranges contra um raise.',
    actions: ['allin', '3bet', 'call', 'fold'],
    highlights: ['allin', '3bet'],
    spots: {
      ...AGAINST_EARLIER,
      SB: { versus: BEFORE_BLINDS },
      BB: { versus: [...BEFORE_BLINDS, 'SB'] },
    },
  },
  'blind-defense': {
    label: 'Blind Defense',
    description: 'Você está no SB ou no BB contra um raise de outra posição.',
    actions: ['allin', '3bet', 'call', 'fold'],
    spots: { SB: { versus: BEFORE_BLINDS }, BB: { versus: BEFORE_BLINDS } },
  },
  'sb-vs-bb': {
    label: 'SB vs BB',
    description: 'BB contra o raise do SB, ou SB contra o 3-bet do BB. A primeira ação do SB fica em RFI.',
    actions: ['allin', '4bet', '3bet', 'call', 'fold'],
    spots: {
      SB: { versus: ['BB'], actions: ['allin', '4bet', 'call', 'fold'] },
      BB: { versus: ['SB'], actions: ['allin', '3bet', 'call', 'fold'] },
    },
  },
  'push-fold': {
    label: 'Push/Fold',
    description: 'Stack curto e ninguém entrou no pote: all-in ou fold.',
    actions: ['allin', 'fold'],
    spots: OPENERS,
    stacks: [20],
  },
  'facing-allin': {
    label: 'Contra all-in',
    description: 'Um oponente abriu all-in e os outros desistiram até você: pagar ou desistir.',
    actions: ['call', 'fold'],
    spots: AGAINST_ALLIN,
  },
  'allin-overcall': {
    label: 'Contra all-in e call',
    description: 'O BTN foi all-in e o SB pagou. O BB decide se entra em um pote de três.',
    actions: ['call', 'fold'],
    spots: { BB: {} },
    formats: ['mtt-3max'],
  },
}

export const SITUATION_ORDER: readonly SituationId[] = [
  'rfi',
  'facing-raise',
  'facing-3bet',
  '3bet',
  'blind-defense',
  'sb-vs-bb',
  'push-fold',
  'facing-allin',
  'allin-overcall',
]
