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

/** Ficha de uma solução de solver: de onde veio e em que condições foi calculada. */
export interface Solution {
  /** Quem calculou ou publicou os dados. */
  source: string
  solver: string
  /** Como a solução foi obtida, incluindo o que o solver simplifica. */
  method?: string
  /** O que o jogo resolvido deixa de fora do jogo real. Com isto, a solução nunca passa de aproximada. */
  simplified?: string
  game: 'mtt' | 'cash'
  players: number
  /** Profundidades efetivas resolvidas, em big blinds. */
  stacks: readonly StackDepth[]
  ante: { type: 'none' | 'big-blind' | 'per-player'; /** Em big blinds. */ amount: number }
  /** Raise inicial, em big blinds. Ausente quando só existe all-in. */
  open?: number
  /** Tamanhos configurados na árvore, como no solver. */
  raiseSizes: string
  model: 'chip-ev' | 'icm'
  /** Data da solução: AAAA-MM-DD. */
  solvedAt: string
  license: string
  /** Precisão informada pelo solver, com a unidade dele. */
  accuracy?: string
  /** Quanto, em média, um adversário perfeito ganharia contra a solução, em big blinds por mão. Só com 2 jogadores. */
  exploitability?: number
  /** false quando as frequências diferem das da solução, por arredondamento ou agrupamento. */
  exact: boolean
  /** Arquivo gerado pelo solver, para conferência. */
  original?: { file: string; sha256: string }
  /** Conferida com o arquivo original. Um arquivo importado nunca se declara conferido. */
  checked?: boolean
  /** Versão publicada dos dados. */
  version?: string
}

export type SourceKind = 'demo' | 'manual' | 'imported' | 'solver'

/** Origem dos dados: sempre exibida junto do range. */
export type RangeSource = { label: string; note?: string } & (
  | { kind: Exclude<SourceKind, 'solver'> }
  | { kind: 'solver'; solution: Solution }
)

export interface Range {
  scenario: Scenario
  /** Mão ausente significa "sem dados", nunca fold. */
  hands: Partial<Record<HandId, HandStrategy>>
  /** Mãos que o próprio jogador não leva até aqui: quem nunca abre 72o não responde a um 3-bet com ela. */
  unreached?: HandId[]
  /** Substitui a origem do conjunto, por exemplo em um range editado. */
  source?: RangeSource
  /** Tamanho de cada ação, em big blinds, quando a fonte informa. */
  sizes?: Partial<Record<ActionId, number>>
}

/** Parte editável de um range, sempre com a origem definida. Os tamanhos só valem para o original. */
export type RangeContent = Required<Pick<Range, 'hands' | 'source'>>

export type TableFormat = 'mtt-hu' | 'mtt-3max' | 'mtt-6max' | 'mtt-9max' | 'sng' | 'custom'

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
