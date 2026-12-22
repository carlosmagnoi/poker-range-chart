import type { HandId } from './hand'

export type ActionId = 'raise' | 'call' | 'fold' | '3bet' | 'limp' | '4bet' | 'allin'
export type PositionId = 'UTG' | 'UTG+1' | 'UTG+2' | 'LJ' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB'
export type SituationId =
  | 'rfi'
  | 'facing-raise'
  | 'facing-3bet'
  | '3bet'
  | 'blind-defense'
  | 'sb-vs-bb'
  | 'push-fold'

/** Profundidade em big blinds. As opções válidas ficam em config/stacks.ts. */
export type StackDepth = number

/** Contexto completo de uma decisão. Cada combinação tem um range próprio. */
export interface Scenario {
  situation: SituationId
  position: PositionId
  stack: StackDepth
  /** Posição do oponente, quando a situação depende dela. */
  versus?: PositionId
}

/** Frequência de cada ação em %, somando 100. */
export type HandStrategy = Partial<Record<ActionId, number>>

export type HandEv = Partial<Record<ActionId, number>>

/** Ficha de uma solução de solver: de onde veio e em que condições foi calculada. */
export interface Solution {
  /** Quem calculou ou publicou os dados. */
  source: string
  solver: string
  game: 'mtt' | 'cash'
  players: number
  /** Profundidade efetiva, em big blinds. */
  stack: StackDepth
  ante: { type: 'none' | 'big-blind' | 'per-player'; /** Em big blinds. */ amount: number }
  /** Tamanhos configurados na árvore, como no solver. */
  raiseSizes: string
  model: 'chip-ev' | 'icm'
  /** Data da solução: AAAA-MM-DD. */
  solvedAt: string
  license: string
  /** Precisão informada pelo solver, com a unidade dele. */
  accuracy?: string
  /** false quando as frequências foram arredondadas ou agrupadas. */
  exact: boolean
  /** Arquivo exportado pelo solver, para conferência. */
  original?: { file: string; sha256: string }
  /** Conferida com o arquivo original. Um JSON importado nunca se declara conferido. */
  checked?: boolean
}

/** Origem dos dados: sempre exibida junto do range. */
export type RangeSource = { label: string; note?: string } & (
  | { kind: 'manual' | 'imported' }
  | { kind: 'solver'; solution: Solution }
)

export interface Range {
  scenario: Scenario
  /** Mão ausente significa "sem dados", nunca fold. */
  hands: Partial<Record<HandId, HandStrategy>>
  /** Substitui a origem do conjunto, por exemplo em um range editado. */
  source?: RangeSource
  /** Mãos que nunca chegam a esta situação na solução. Não são fold nem falta de dados. */
  unreached?: HandId[]
  /** Parte das vezes em que a mão chega à situação, de 0 a 1. Ausente: sempre. */
  reach?: Partial<Record<HandId, number>>
  /** EV de cada ação, em big blinds, quando a fonte informa. */
  ev?: Partial<Record<HandId, HandEv>>
  /** Tamanho de cada ação, em big blinds, quando a fonte informa. */
  sizes?: Partial<Record<ActionId, number>>
}

/**
 * Parte editável de um range, sempre com a origem definida. EV e mãos ausentes
 * ficam de fora: só valem para a estratégia original.
 */
export type RangeContent = Required<Pick<Range, 'hands' | 'source'>>

export type TableFormat = 'mtt-6max' | 'mtt-9max' | 'sng' | 'custom'

/** Conjunto de ranges: unidade da biblioteca e do arquivo JSON. */
export interface RangeSet {
  schemaVersion: 2
  id: string
  name: string
  format: TableFormat
  source: RangeSource
  /** Data ISO do último salvamento. */
  updatedAt?: string
  ranges: Range[]
}
