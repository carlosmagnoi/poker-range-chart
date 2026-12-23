// Imprime as frequências do 3-Max publicado, para engine/src/bin/research.rs medir.
// Uma linha por stack: stack e 6 × 169 frequências de jogar, de 0 a 1.
import { readFileSync } from 'node:fs'

const { ranges } = JSON.parse(readFileSync(new URL('../src/data/solver/pushfold-3max.json', import.meta.url), 'utf8'))
const RANKS = 'AKQJT98765432'
const HANDS = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => RANKS[Math.min(row, col)] + RANKS[Math.max(row, col)] + (row === col ? '' : col > row ? 's' : 'o')),
)
/** Na ordem dos pontos de decisão do motor: em cada um, o fold é explorado antes do all-in. */
const SPOTS = [
  ['push-fold', 'BTN'],
  ['push-fold', 'SB'],
  ['facing-allin', 'BB', 'SB'],
  ['facing-allin', 'SB', 'BTN'],
  ['facing-allin', 'BB', 'BTN'],
  ['allin-overcall', 'BB'],
]
for (const stack of new Set(ranges.map(({ scenario }) => scenario.stack))) {
  const values = SPOTS.flatMap(([situation, position, versus]) => {
    const range = ranges.find(
      ({ scenario: s }) => s.stack === stack && s.situation === situation && s.position === position && s.versus === versus,
    )
    return HANDS.map((hand) => (100 - (range.hands[hand].fold ?? 0)) / 100)
  })
  console.log(stack, values.join(' '))
}
