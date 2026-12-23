import type { StackDepth } from '../types/strategy'

/** Acima disto, em big blinds por mão, uma solução de 2 jogadores continua aproximada. */
export const MAX_EXPLOITABILITY = 0.0005

/** Parâmetros do conjunto oficial. Uma solução com qualquer valor diferente não entra. */
export const GTO_SPEC = {
  id: 'gto-9max-chipev',
  format: 'mtt-9max',
  model: 'chip-ev',
  /** Em big blinds, pago pelo BB. */
  ante: 1,
  /** Raise inicial, em big blinds. */
  open: 2.2,
  stacks: [100, 50, 30, 20] as readonly StackDepth[],
} as const
