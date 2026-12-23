import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAX_EXPLOITABILITY } from '../config/gto'
import { createEngine } from '../engine/bindings'
import { findRange, getBuiltInSets } from '../services/rangeRepository'
import type { Card, HandId } from '../types/hand'
import { getDataStatus } from './dataStatus'
import { getCombos, MATRIX } from './hands'
import { getPlayedWeights } from './strategy'

const set = getBuiltInSets().find(({ format }) => format === 'mtt-hu')!
const solution = set.source.kind === 'solver' ? set.source.solution : undefined
const engine = await createEngine(readFileSync(new URL('../engine/engine.wasm', import.meta.url)))
const HANDS = MATRIX.map(({ id }) => id)

const same = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit
/** Distribuições das duas mãos que não repetem carta. */
const WAYS = HANDS.map((a) =>
  HANDS.map((b) => {
    const others = getCombos(b)
    return getCombos(a).reduce((sum, x) => sum + others.filter((y) => !x.some((p) => y.some((q) => same(p, q)))).length, 0)
  }),
)
const DEALS = 1326 * 1225
const share = (hand: HandId, weights: number[]) =>
  engine.run({ type: 'equity', hand, weights, opponents: 1 })?.share ?? 0

/**
 * Exploitability recalculada pelas fórmulas do push/fold, sem a árvore, o CFR nem a melhor resposta do motor.
 * SB 0,5; BB 1 e ante de 1 pago pelo BB.
 */
function getExploitability(stack: number): number {
  const weights = (scenario: Parameters<typeof findRange>[1]) => getPlayedWeights(findRange(set, scenario)!.hands)
  const push = weights({ situation: 'push-fold', position: 'SB', stack })
  const call = weights({ situation: 'facing-allin', position: 'BB', versus: 'SB', stack })
  /** Pote disputado e quanto cada um arrisca: o BB só cobre o stack menos o ante. */
  const pot = 2 * stack - 1
  const bet = stack - 1
  let total = 0
  HANDS.forEach((hand, i) => {
    const deals = WAYS[i].reduce((sum, n) => sum + n, 0)
    const called = WAYS[i].reduce((sum, n, j) => sum + n * call[j], 0)
    const pushed = WAYS[i].reduce((sum, n, j) => sum + n * push[j], 0)
    // Ganho de jogar em vez de desistir. Desistir custa 0,5 ao SB e 2 ao BB.
    const pushGain = called * (share(hand, call) * pot - bet) + (deals - called) * 2 + deals * 0.5
    const callGain = pushed * (share(hand, push) * pot - bet - 1 + 2)
    total += Math.max(pushGain, 0) - push[i] * pushGain + Math.max(callGain, 0) - call[i] * callGain
  })
  return total / DEALS / 2
}

describe('push/fold heads-up', () => {
  it('cobre as duas decisões de cada stack', () => {
    expect(set.ranges).toHaveLength(16)
    for (const range of set.ranges) expect(Object.keys(range.hands)).toHaveLength(169)
  })

  it('tem a exploitability publicada, medida por outro caminho', () => {
    const errors = solution!.stacks.map(getExploitability)
    // Em 3 BB os dois jogam todas as mãos, e o erro é mesmo zero.
    expect(Math.min(...errors)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...errors)).toBeLessThanOrEqual(solution!.exploitability! + 1e-9)
    // O valor publicado é o pior stack, arredondado para cima na sexta casa.
    expect(Math.max(...errors)).toBeGreaterThan(solution!.exploitability! - 1e-6 - 1e-9)
  })

  it('é validado porque foi conferido e está abaixo do limite, medido de novo aqui', () => {
    const [range] = set.ranges
    expect(getDataStatus(range, set.source)).toBe('verified')
    expect(Math.max(...solution!.stacks.map(getExploitability))).toBeLessThan(MAX_EXPLOITABILITY)
    const change = (values: object) =>
      getDataStatus(range, { kind: 'solver', label: 'x', solution: { ...solution!, ...values } })
    expect(change({ exploitability: MAX_EXPLOITABILITY })).toBe('verified')
    expect(change({ exploitability: MAX_EXPLOITABILITY * 1.01 })).toBe('approximate')
    expect(change({ checked: false })).toBe('approximate')
  })
})
