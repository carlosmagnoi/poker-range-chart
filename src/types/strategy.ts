import type { HandId } from './hand'

export type ActionId = 'raise' | 'call' | 'fold' | '3bet' | 'limp' | '4bet' | 'allin'
export type PositionId = 'UTG' | 'UTG+1' | 'MP' | 'LJ' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB'
export type SituationId =
  | 'rfi'
  | 'facing-raise'
  | 'facing-3bet'
  | '3bet'
  | 'blind-defense'
  | 'sb-vs-bb'
  | 'push-fold'
  | 'facing-allin'
  | 'allin-overcall'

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

export type SourceKind = 'demo' | 'manual' | 'imported' | 'solver'

/** Origem dos dados: sempre exibida junto do range. */
export interface RangeSource {
  kind: SourceKind
  label: string
  note?: string
}

export interface Range {
  scenario: Scenario
  /** Mão ausente significa "sem dados", nunca fold. */
  hands: Partial<Record<HandId, HandStrategy>>
  /** Substitui a origem do conjunto, por exemplo em um range editado. */
  source?: RangeSource
}

/** Parte editável de um range, sempre com a origem definida. */
export type RangeContent = Required<Omit<Range, 'scenario'>>

export type TableFormat = 'mtt-3max' | 'mtt-6max' | 'mtt-9max' | 'sng' | 'custom'

/** Conjunto de ranges: unidade da biblioteca e do arquivo JSON. */
export interface RangeSet {
  schemaVersion: 1
  id: string
  name: string
  format: TableFormat
  source: RangeSource
  /** Data ISO do último salvamento. */
  updatedAt?: string
  ranges: Range[]
}
