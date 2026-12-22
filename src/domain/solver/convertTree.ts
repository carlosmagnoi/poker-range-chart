import { FORMATS } from '../../config/formats'
import type { HandId } from '../../types/hand'
import type { ActionId, HandEv, HandStrategy, PositionId, Range, Scenario, TableFormat } from '../../types/strategy'
import { describeScenario } from '../describeScenario'
import type { SolverNode, SolverTree } from './tree'

export interface Conversion {
  format: TableFormat
  ranges: Range[]
  /** Decisões com lugar no app, mas que não puderam ser usadas. */
  problems: string[]
  /** Ramos da árvore que o app ainda não representa. */
  skipped: { afterCall: number; afterAllIn: number }
}

export interface ConvertOptions {
  /** Quantas unidades do arquivo valem 1 BB. Ausente: o EV fica de fora. */
  evPerBigBlind?: number
}

/** Raises da mão até aqui. Quem não aparece desistiu ou ainda não agiu. */
type Line = readonly PositionId[]

const AGGRESSIVE: readonly ActionId[] = ['raise', '3bet', '4bet']
const EPSILON = 1e-6
const TOLERANCE = 1e-4

const TABLES: Partial<Record<number, TableFormat>> = { 9: 'mtt-9max', 6: 'mtt-6max' }

/** Situação do app para quem age depois destes raises, se todos os outros desistiram. */
function getScenario(raises: Line, position: PositionId, stack: number): Scenario | undefined {
  const [opener, reraiser] = raises
  if (!opener) return position === 'BB' ? undefined : { situation: 'rfi', position, stack }
  if (!reraiser) {
    const situation =
      opener === 'SB' ? 'sb-vs-bb' : position === 'SB' || position === 'BB' ? 'blind-defense' : 'facing-raise'
    return { situation, position, versus: opener, stack }
  }
  if (position !== opener) return undefined
  return { situation: opener === 'SB' ? 'sb-vs-bb' : 'facing-3bet', position, versus: reraiser, stack }
}

const clean = (value: number) => Number(value.toFixed(6))

/**
 * Percorre a árvore e separa as decisões que o app representa: abrir, enfrentar
 * um raise e enfrentar um 3-bet, sempre com uma só pessoa no pote além de quem age.
 */
export async function convertTree(tree: SolverTree, { evPerBigBlind }: ConvertOptions = {}): Promise<Conversion> {
  const { players, stack } = tree
  const format = TABLES[players]
  if (!format) throw new Error(`a solução é para ${players} jogadores. O app aceita 9 ou 6`)
  const { positions } = FORMATS[format]
  const seats = new Map<number, PositionId>()
  const ranges: Range[] = []
  const problems: string[] = []
  const skipped = { afterCall: 0, afterAllIn: 0 }

  // Com ante, o all-in aposta um pouco menos que o stack.
  const isAllIn = (amount: number) => amount >= stack - tree.ante - EPSILON

  /** Todos desistem até o SB: a ordem das decisões revela quem é cada jogador. */
  const readSeats = async () => {
    let id: string | undefined = tree.root
    for (const position of positions.slice(0, -1)) {
      if (id === undefined) throw new Error(`a árvore termina antes do ${position}. Exporte a mão inteira`)
      const node: SolverNode = await tree.readNode(id)
      if (seats.has(node.player)) throw new Error(`a árvore não segue a ordem da mesa no ${position}`)
      seats.set(node.player, position)
      id = node.actions.find(({ type }) => type === 'fold')?.next
    }
  }

  const nameActions = (node: SolverNode, raises: Line): ActionId[] =>
    node.actions.map(({ type, amount }) => {
      if (type === 'fold') return 'fold'
      if (type === 'call') return raises.length === 0 ? 'limp' : 'call'
      return isAllIn(amount) ? 'allin' : AGGRESSIVE[raises.length]
    })

  /** Devolve o motivo quando a decisão não pode ser usada como está. */
  const convertNode = (node: SolverNode, scenario: Scenario, actions: ActionId[]): Range | string => {
    const repeated = actions.find((action, index) => actions.indexOf(action) !== index)
    if (repeated) return 'a solução tem mais de um tamanho para a mesma ação, e o app guarda um só'

    const hands: Partial<Record<HandId, HandStrategy>> = {}
    const ev: Partial<Record<HandId, HandEv>> = {}
    const reach: Partial<Record<HandId, number>> = {}
    const unreached: HandId[] = []
    for (const [id, hand] of node.hands) {
      if (hand.reach === 0) {
        unreached.push(id)
        continue
      }
      const total = hand.played.reduce((sum, share) => sum + share, 0)
      if (Math.abs(total - 1) > TOLERANCE) return `as frequências de ${id} somam ${clean(total * 100)}%`
      hands[id] = Object.fromEntries(
        actions.flatMap((action, index) => (hand.played[index] > 0 ? [[action, clean(hand.played[index] * 100)]] : [])),
      )
      if (hand.reach < 1) reach[id] = hand.reach
      const { evs } = hand
      if (evs && evPerBigBlind) {
        ev[id] = Object.fromEntries(actions.map((action, index) => [action, clean(evs[index] / evPerBigBlind)]))
      }
    }
    if (Object.keys(hands).length === 0) return 'nenhuma mão chega a esta decisão'

    const sizes = Object.fromEntries(
      node.actions.flatMap(({ type, amount }, index) => (type === 'raise' ? [[actions[index], clean(amount)]] : [])),
    )
    return {
      scenario,
      hands,
      ...(unreached.length ? { unreached } : {}),
      ...(Object.keys(reach).length ? { reach } : {}),
      ...(Object.keys(ev).length ? { ev } : {}),
      ...(Object.keys(sizes).length ? { sizes } : {}),
    }
  }

  const visit = async (id: string, raises: Line): Promise<void> => {
    const node = await tree.readNode(id)
    const position = seats.get(node.player) ?? 'BB'
    const scenario = getScenario(raises, position, stack)
    const actions = nameActions(node, raises)
    if (scenario) {
      const result = convertNode(node, scenario, actions)
      if (typeof result === 'string') problems.push(`${describeScenario(scenario)}: ${result}`)
      else ranges.push(result)
    }
    // A resposta de quem abriu encerra o que o app representa.
    if (raises.length === 2 && position === raises[0]) return

    for (const [index, { type, next }] of node.actions.entries()) {
      if (next === undefined) continue
      if (type === 'fold') await visit(next, raises)
      else if (raises.length === 2) continue
      else if (type === 'call') skipped.afterCall++
      else if (actions[index] === 'allin') skipped.afterAllIn++
      // Com dois tamanhos, não há como dizer a qual deles a resposta pertence.
      else if (actions.indexOf(actions[index]) === actions.lastIndexOf(actions[index])) await visit(next, [...raises, position])
    }
  }

  await readSeats()
  await visit(tree.root, [])
  return { format, ranges, problems, skipped }
}
