import { MATRIX, RANKS } from '../domain/hands'
import type { Card, Combo, HandId, Suit } from '../types/hand'
import type { EngineAnswer, EngineCall, Equity, FinalHands } from './protocol'

/** Funções exportadas por engine/src/wasm.rs. */
interface Exports {
  memory: WebAssembly.Memory
  output: () => number
  class_combos: (index: number) => number
  class_final_hands: (index: number) => number
  weights: () => number
  equity: () => number
  class_equity: (index: number, opponents: number, deals: number) => number
}

export interface Engine {
  getCombos: (hand: HandId) => Combo[]
  run: <C extends EngineCall>(call: C) => EngineAnswer<C>
}

/** Margem de erro de até 0,15 ponto percentual, em menos de um segundo. */
const DEALS = 500_000

/** Ordem dos naipes no motor. */
const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c']
/** No motor os ranks crescem do 2 ao ás. */
const toCard = (index: number): Card => ({ rank: RANKS[12 - (index >> 2)], suit: SUITS[index & 3] })

/** Traduz os números do WebAssembly para os tipos do app. */
export async function createEngine(bytes: BufferSource): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(bytes)
  const engine = instance.exports as unknown as Exports
  // O motor numera as classes na ordem da matriz.
  const indexOf = (hand: HandId) => {
    const index = MATRIX.findIndex(({ id }) => id === hand)
    if (index < 0) throw new Error(`mão desconhecida: ${hand}`)
    return index
  }
  const getEquity = ({ hand, weights, opponents }: Extract<EngineCall, { type: 'equity' }>): Equity | null => {
    if (weights.length !== MATRIX.length) throw new Error('o range precisa de um peso por mão')
    new Float64Array(engine.memory.buffer, engine.weights(), MATRIX.length).set(weights)
    if (engine.class_equity(indexOf(hand), opponents, DEALS) === 0) return null
    const [win, tie, share, error] = new Float64Array(engine.memory.buffer, engine.equity(), 4)
    return { win, tie, share, error }
  }
  const call = (run: (index: number) => number, hand: HandId): number[] => {
    const length = run(indexOf(hand))
    return [...new Uint32Array(engine.memory.buffer, engine.output(), length)]
  }
  return {
    getCombos: (hand) => {
      const cards = call(engine.class_combos, hand).map(toCard)
      return Array.from({ length: cards.length / 2 }, (_, i): Combo => [cards[2 * i], cards[2 * i + 1]])
    },
    run: <C extends EngineCall>(request: C) =>
      (request.type === 'equity'
        ? getEquity(request)
        : (call(engine.class_final_hands, request.hand) satisfies FinalHands)) as EngineAnswer<C>,
  }
}
