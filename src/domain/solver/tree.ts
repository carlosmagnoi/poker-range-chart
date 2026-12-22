import type { HandId } from '../../types/hand'

/** Árvore de decisões de um solver, sem nada do formato de arquivo. Valores em big blinds. */
export interface SolverTree {
  players: number
  /** Profundidade inicial, igual para todos. */
  stack: number
  ante: number
  root: string
  readNode: (id: string) => Promise<SolverNode>
}

export interface SolverAction {
  type: 'fold' | 'call' | 'raise'
  /** Total apostado pelo jogador depois da ação. */
  amount: number
  /** Próxima decisão. Ausente quando a mão termina ou segue para o flop. */
  next?: string
}

export interface SolverHand {
  /** Parte das vezes em que a mão chega a esta decisão, de 0 a 1. */
  reach: number
  /** Frequência de cada ação, de 0 a 1, na ordem de `actions`. */
  played: number[]
  /** EV de cada ação, na mesma ordem e na unidade do arquivo. */
  evs?: number[]
}

export interface SolverNode {
  player: number
  actions: SolverAction[]
  hands: ReadonlyMap<HandId, SolverHand>
}
