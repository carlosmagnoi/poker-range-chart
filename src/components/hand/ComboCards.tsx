import type { Card, Combo } from '../../types/hand'

const SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣' } as const

function CardLabel({ card }: { card: Card }) {
  return (
    <span data-suit={card.suit}>
      {card.rank}
      {SUIT_SYMBOL[card.suit]}
    </span>
  )
}

export function ComboCards({ combos }: { combos: Combo[] }) {
  return (
    <ul className="combos">
      {combos.map(([a, b]) => (
        <li key={a.rank + a.suit + b.rank + b.suit}>
          <CardLabel card={a} />
          <CardLabel card={b} />
        </li>
      ))}
    </ul>
  )
}
