import { MATRIX } from '../domain/hands'

// Exportação artificial, só para testes: estratégia uniforme, sem nenhum significado de jogo.

const BB = 100
type Action = { type: string; amount: number; node?: number }
interface Options {
  players?: number
  stack?: number
  /** Tamanhos de open, em BB. */
  opens?: number[]
}

/** Árvore com open, 3-bet, all-in e call, nos nomes de campos que o leitor espera. */
export function buildHrcExport({ players = 9, stack = 20, opens = [2] }: Options = {}): Map<string, string> {
  const files = new Map<string, string>()
  const allIn = (stack - 1) * BB
  let count = 0

  const write = (player: number, actions: Action[], id: number, reach = 1) => {
    const share = 1 / actions.length
    const hands = MATRIX.map(({ id: hand, kind }) => [
      hand,
      {
        weight: reach < 1 && kind === 'offsuit' ? 0 : reach,
        played: actions.map(() => share),
        evs: actions.map((_, index) => index * BB),
      },
    ])
    files.set(`nodes/${id}.json`, JSON.stringify({ player, street: 0, actions, hands: Object.fromEntries(hands) }))
  }

  /** Decisão de `player`; devolve o número do nó, ou undefined se a mão acabou. */
  const build = (player: number, raises: number[]): number | undefined => {
    const last = players - 1
    if (raises.length === 0 && player === last) return undefined
    if (raises.length === 1 && player > last) return undefined
    const opener = raises[0]
    const actor = raises.length === 2 && player > last ? opener : player
    const id = count++
    const fold: Action = { type: 'F', amount: 0, node: actor === opener ? undefined : build(player + 1, raises) }
    const call: Action = { type: 'C', amount: raises.length ? 2 * BB : BB, node: 90000 }
    const shove: Action = { type: 'R', amount: allIn, node: 90001 }
    const sizes = raises.length === 0 ? opens : raises.length === 1 ? [6] : []
    const next = (size: number): Action => ({ type: 'R', amount: size * BB, node: build(player + 1, [...raises, player]) })
    write(actor, [fold, call, ...sizes.map(next), shove], id, actor === opener ? 0.5 : 1)
    return id
  }
  build(0, [])

  files.set(
    'settings.json',
    JSON.stringify({ handdata: { stacks: Array(players).fill(stack * BB), blinds: [BB, BB / 2, BB] }, eqmodel: { id: 'chipev' } }),
  )
  return files
}

export const asFiles = (files: Map<string, string>) => ({
  names: [...files.keys()],
  readText: async (name: string) => files.get(name)!,
})
