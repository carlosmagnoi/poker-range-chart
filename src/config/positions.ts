import type { PositionId } from '../types/strategy'

export const POSITIONS: Record<PositionId, { name: string }> = {
  UTG: { name: 'Under the Gun' },
  'UTG+1': { name: 'Under the Gun + 1' },
  'UTG+2': { name: 'Under the Gun + 2' },
  LJ: { name: 'Lojack' },
  HJ: { name: 'Hijack' },
  CO: { name: 'Cutoff' },
  BTN: { name: 'Button' },
  SB: { name: 'Small Blind' },
  BB: { name: 'Big Blind' },
}

/** Ordem de ação antes do flop, em mesa de 9 lugares. */
export const POSITION_ORDER: readonly PositionId[] = ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']
