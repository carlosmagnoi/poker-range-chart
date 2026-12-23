import { MATRIX, RANKS } from '../domain/hands'
import type { Card, Combo, HandId, Suit } from '../types/hand'

/** Funções exportadas por engine/src/wasm.rs. */
interface Exports {
  memory: WebAssembly.Memory
  output: () => number
  class_combos: (index: number) => number
  class_final_hands: (index: number) => number
}

/** Bordos que terminam em cada jogo, da carta alta ao straight flush. */
export type FinalHands = readonly number[]

export interface Engine {
  getCombos: (hand: HandId) => Combo[]
  getFinalHands: (hand: HandId) => FinalHands
}

/** Ordem dos naipes no motor. */
const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c']
/** No motor os ranks crescem do 2 ao ás. */
const toCard = (index: number): Card => ({ rank: RANKS[12 - (index >> 2)], suit: SUITS[index & 3] })

/** Traduz os números do WebAssembly para os tipos do app. */
export async function createEngine(bytes: BufferSource): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(bytes)
  const engine = instance.exports as unknown as Exports
  const call = (run: (index: number) => number, hand: HandId): number[] => {
    // O motor numera as classes na ordem da matriz.
    const length = run(MATRIX.findIndex(({ id }) => id === hand))
    if (length === 0) throw new Error(`mão desconhecida: ${hand}`)
    return [...new Uint32Array(engine.memory.buffer, engine.output(), length)]
  }
  return {
    getCombos: (hand) => {
      const cards = call(engine.class_combos, hand).map(toCard)
      return Array.from({ length: cards.length / 2 }, (_, i): Combo => [cards[2 * i], cards[2 * i + 1]])
    },
    getFinalHands: (hand) => call(engine.class_final_hands, hand),
  }
}
