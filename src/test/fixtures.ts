import { STACK_DEPTHS } from '../config/stacks'
import { MATRIX } from '../domain/hands'
import type { Range, RangeSet, Scenario, Solution } from '../types/strategy'

// Valores artificiais, só para testes. Não representam estratégia e nunca entram no app.

const SPOTS: Scenario[] = [
  ...(['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const).flatMap((position) =>
    STACK_DEPTHS.map((stack): Scenario => ({ situation: 'rfi', position, stack })),
  ),
  { situation: 'facing-raise', position: 'BTN', versus: 'CO', stack: 100 },
  { situation: 'facing-3bet', position: 'CO', versus: 'BTN', stack: 100 },
  { situation: 'blind-defense', position: 'BB', versus: 'BTN', stack: 100 },
  { situation: 'sb-vs-bb', position: 'BB', versus: 'SB', stack: 100 },
  { situation: 'push-fold', position: 'BTN', stack: 20 },
]
const PLAYED = { rfi: 'raise', 'facing-3bet': 'call', 'push-fold': 'allin' } as const

/** Cada cenário joga uma quantidade diferente de mãos, na ordem da matriz. */
const buildRange = (scenario: Scenario, index: number): Range => {
  const action = PLAYED[scenario.situation as keyof typeof PLAYED] ?? '3bet'
  return {
    scenario,
    hands: Object.fromEntries(MATRIX.map(({ id }, i) => [id, i <= index + 5 ? { [action]: 100 } : { fold: 100 }])),
  }
}

export const testSet: RangeSet = {
  schemaVersion: 2,
  id: 'teste',
  name: 'Conjunto de teste',
  format: 'mtt-6max',
  source: { kind: 'imported', label: 'Teste' },
  ranges: SPOTS.map(buildRange),
}

export const testSolution: Solution = {
  source: 'Teste',
  solver: 'Solver de teste',
  game: 'mtt',
  players: 9,
  stack: 20,
  ante: { type: 'big-blind', amount: 1 },
  raiseSizes: 'Open 2 BB',
  model: 'chip-ev',
  solvedAt: '2026-01-31',
  license: 'Teste',
  accuracy: '0,1',
  exact: true,
  original: { file: 'teste.json', sha256: 'a'.repeat(64) },
  checked: true,
}

export const solverSet = (solution: Partial<Solution> = {}, range: Partial<Range> = {}): RangeSet => ({
  ...testSet,
  format: 'mtt-9max',
  source: { kind: 'solver', label: 'Teste', solution: { ...testSolution, ...solution } },
  ranges: [{ ...buildRange({ situation: 'rfi', position: 'UTG+2', stack: 20 }, 3), ...range }],
})
