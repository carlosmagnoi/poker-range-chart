import type { Combo, HandId, HandKind, MatrixCell, Rank, Suit } from '../types/hand'

export const RANKS: readonly Rank[] = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2']
const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c']

export const COMBOS_PER_KIND: Record<HandKind, number> = { pair: 6, suited: 4, offsuit: 12 }

/**
 * Linha e coluna percorrem os ranks de A a 2.
 * Na diagonal ficam os pares; acima dela, suited; abaixo, offsuit.
 * A carta mais alta vem sempre primeiro.
 */
function buildCell(row: number, col: number): MatrixCell {
  const high = RANKS[Math.min(row, col)]
  const low = RANKS[Math.max(row, col)]
  if (row === col) return { id: `${high}${low}`, kind: 'pair', row, col }
  return col > row
    ? { id: `${high}${low}s`, kind: 'suited', row, col }
    : { id: `${high}${low}o`, kind: 'offsuit', row, col }
}

/** As 169 mãos, linha por linha. Calculadas uma única vez. */
export const MATRIX: readonly MatrixCell[] = RANKS.flatMap((_, row) =>
  RANKS.map((_, col) => buildCell(row, col)),
)

const CELL_BY_ID: ReadonlyMap<string, MatrixCell> = new Map(MATRIX.map((cell) => [cell.id, cell]))

export const isHandId = (value: string): value is HandId => CELL_BY_ID.has(value)

export function getCell(id: HandId): MatrixCell {
  const cell = CELL_BY_ID.get(id)
  if (!cell) throw new Error(`Mão inválida: ${id}`)
  return cell
}

/** Todas as combinações de cartas de um tipo de mão. */
export function getCombos(id: HandId): Combo[] {
  const { kind, row, col } = getCell(id)
  const high = RANKS[Math.min(row, col)]
  const low = RANKS[Math.max(row, col)]
  return SUITS.flatMap((a, i) =>
    SUITS.filter((b, j) => (kind === 'pair' ? j > i : kind === 'suited' ? a === b : a !== b)).map(
      (b): Combo => [
        { rank: high, suit: a },
        { rank: low, suit: b },
      ],
    ),
  )
}
