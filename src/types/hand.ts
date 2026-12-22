export type Rank = 'A' | 'K' | 'Q' | 'J' | 'T' | '9' | '8' | '7' | '6' | '5' | '4' | '3' | '2'
export type Suit = 's' | 'h' | 'd' | 'c'
export type HandKind = 'pair' | 'suited' | 'offsuit'

/** Tipo de mão em notação padrão: "AA", "AKs", "AKo". Existem 169. */
export type HandId = `${Rank}${Rank}` | `${Rank}${Rank}s` | `${Rank}${Rank}o`

export interface Card {
  rank: Rank
  suit: Suit
}

/** Duas cartas específicas, por exemplo A♠ K♠. Existem 1.326. */
export type Combo = readonly [Card, Card]

export interface MatrixCell {
  id: HandId
  kind: HandKind
  row: number
  col: number
}
