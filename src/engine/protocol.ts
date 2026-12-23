import type { HandId } from '../types/hand'

/** Bordos que terminam em cada jogo, da carta alta ao straight flush. */
export type FinalHands = readonly number[]

/** Partes de 0 a 1. */
export interface Equity {
  win: number
  tie: number
  /** Parte do pote, em média. */
  share: number
  /** Erro padrão de `share`. Zero quando o cálculo é exato. */
  error: number
}

/** O que o app pode pedir ao motor. */
export type EngineCall =
  | { type: 'final-hands'; hand: HandId }
  | {
      type: 'equity'
      hand: HandId
      /** Peso de cada mão no range dos oponentes, de 0 a 1, na ordem da matriz. */
      weights: readonly number[]
      opponents: number
    }

/** `null` na equity: as cartas pedidas não cabem no mesmo baralho. */
export type EngineAnswer<C extends EngineCall> = C extends { type: 'equity' } ? Equity | null : FinalHands

export interface EngineRequest {
  id: number
  call: EngineCall
}
export type EngineResponse = { id: number } & ({ answer: EngineAnswer<EngineCall> } | { error: string })
