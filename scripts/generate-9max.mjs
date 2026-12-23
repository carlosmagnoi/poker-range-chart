// Converte a saída de engine/src/bin/solve-9max.rs no conjunto embutido "MTT 9-Max 20 BB (aproximado)".
// Publica só RFI: contra um raise, a hipótese sobre o flop distorce demais as defesas. Ver docs/MULTIAGENTE.md.
// Uso: node scripts/generate-9max.mjs <solucao.json> <outra-semente.json> <sem-flop.json> <AAAA-MM-DD>
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const [, , file, checkFile, noFlopFile, date] = process.argv
if (!date) throw new Error('Informe a solução, a de outra semente, a do jogo sem flop e a data do cálculo.')

/** Limites para publicar, mesmo como aproximação. */
const MAX_GAIN = 0.005
const MAX_DIFFERENCE = 2

const RANKS = 'AKQJT98765432'
/** Mesma ordem da matriz: linha por linha. */
const HANDS = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => ({
    id: RANKS[Math.min(row, col)] + RANKS[Math.max(row, col)] + (row === col ? '' : col > row ? 's' : 'o'),
    combos: row === col ? 6 : col > row ? 4 : 12,
  })),
)
const ACTIONS = { raise2200: 'raise', allin: 'allin', call: 'limp', fold: 'fold' }

const text = readFileSync(file, 'utf8')
const solution = JSON.parse(text)
const check = JSON.parse(readFileSync(checkFile, 'utf8'))
const noFlop = JSON.parse(readFileSync(noFlopFile, 'utf8'))
if (noFlop.flops !== 0 || noFlop.stack !== solution.stack) throw new Error('O terceiro arquivo não é o jogo sem flop deste stack.')
if (solution.seed === check.seed) throw new Error('As duas soluções usaram a mesma semente.')
for (const key of ['stack', 'mostIn', 'decisions']) {
  if (solution[key] !== check[key]) throw new Error(`As soluções diferem em ${key}.`)
}
const gain = Math.max(...solution.high)
if (!(gain <= MAX_GAIN)) throw new Error(`Alguém ganharia até ${gain} BB por mão, acima de ${MAX_GAIN}.`)

const opens = ({ spots }) => spots.filter(({ before }) => before.length === 0)
const played = ({ actions, hands }) => hands.map((mix) => 100 - mix[actions.indexOf('fold')])
/** Quanto o BTN abre, em % das combinações. */
const share = (result) =>
  Math.round(played(opens(result).find(({ seat }) => seat === 'BTN')).reduce((sum, value, i) => sum + HANDS[i].combos * value, 0) / 1326)
/** Diferença média da chance de jogar, com o peso das combinações. */
const differences = opens(solution).map((spot) => {
  const other = played(opens(check).find(({ seat }) => seat === spot.seat))
  return played(spot).reduce((sum, value, i) => sum + HANDS[i].combos * Math.abs(value - other[i]), 0) / 1326
})
const difference = Math.max(...differences)
if (!(difference <= MAX_DIFFERENCE)) throw new Error(`As sementes diferem em ${difference} pontos.`)

const ranges = opens(solution).map(({ seat, actions, hands }) => ({
  scenario: { situation: 'rfi', position: seat, stack: solution.stack },
  hands: Object.fromEntries(
    hands.map((mix, i) => [
      HANDS[i].id,
      Object.fromEntries(mix.map((frequency, a) => [ACTIONS[actions[a]], frequency]).filter(([, value]) => value > 0)),
    ]),
  ),
  sizes: { raise: 2.2 },
}))
if (ranges.length !== 8) throw new Error('Faltam posições.')

const shown = (value, digits) => value.toLocaleString('pt-BR', { maximumFractionDigits: digits })
const up = (value, digits) => shown(Math.ceil(value * 10 ** digits) / 10 ** digits, digits)
const meta = {
  schemaVersion: 2,
  id: 'mtt-9max-20bb-aproximado',
  name: `MTT 9-Max ${solution.stack} BB (aproximado)`,
  format: 'mtt-9max',
  source: {
    kind: 'solver',
    label: 'Calculado pelo motor do app',
    note: `Supõe que ninguém aposta depois do flop, e isso muda muito os ranges: o BTN joga ${share(solution)}% das mãos aqui e ${share(noFlop)}% em um jogo sem flop. Estudo preliminar, não referência de jogo.`,
    solution: {
      source: 'Cálculo próprio do projeto',
      solver: 'engine 0.1.0',
      method: `CFR por amostragem, ${shown(solution.rounds, 0)} rodadas, sobre 169 classes de mão, com as cartas de quem desistiu. Frequências publicadas com 0,1% de resolução, e o erro é medido sobre elas. Repetido com outra semente: as aberturas diferem em até ${up(difference, 1)} ponto, em média.`,
      simplified: `Quando a mão chega ao flop, ninguém aposta mais e o pote é decidido no river. No máximo ${solution.mostIn} jogadores entram no pote. Contra um raise só existe fold, call ou all-in. Só o SB pode dar limp.`,
      game: 'mtt',
      players: 9,
      stacks: [solution.stack],
      ante: { type: 'big-blind', amount: 1 },
      open: 2.2,
      raiseSizes: 'Open 2,2 BB ou all-in. Reraise só all-in',
      model: 'chip-ev',
      accuracy: `Mudando sozinho, ninguém ganharia mais que cerca de ${up(gain, 3)} BB por mão neste jogo simplificado`,
      exact: true,
      solvedAt: date,
      license: 'Dados próprios do projeto',
      original: { file: 'solucao-9max-20bb.json', sha256: createHash('sha256').update(text).digest('hex') },
      checked: true,
    },
  },
}
const head = JSON.stringify(meta, null, 2).replace(/\n}$/, '')
const lines = ranges.map((range) => `    ${JSON.stringify(range)}`).join(',\n')
writeFileSync(new URL('../src/data/solver/9max-20bb.json', import.meta.url), `${head},\n  "ranges": [\n${lines}\n  ]\n}\n`)
console.log(`${ranges.length} ranges, ganho de até ${gain} BB por mão, sementes diferem em até ${difference.toFixed(2)} pontos`)
