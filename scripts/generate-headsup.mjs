// Converte a saída de engine/src/bin/solve-pushfold.rs no conjunto embutido "MTT Heads-Up Push/Fold".
// Uso: node scripts/generate-headsup.mjs <solucao.json> <AAAA-MM-DD>
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const [, , file, date] = process.argv
if (!file || !date) throw new Error('Informe o arquivo da solução e a data do cálculo.')

const text = readFileSync(file, 'utf8')
const solutions = JSON.parse(text)
const rounds = solutions[0].rounds
if (solutions.some((solution) => solution.rounds !== rounds)) throw new Error('Os stacks usaram rodadas diferentes.')
// Com dois jogadores e soma zero, a exploitability é a média dos ganhos possíveis.
const exploitability = Math.max(...solutions.map(({ gains }) => (gains[0] + gains[1]) / 2))
const rounded = Math.ceil(exploitability * 1e5) / 1e5

const RANKS = 'AKQJT98765432'
/** Mesma ordem da matriz: linha por linha. */
const HANDS = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => RANKS[Math.min(row, col)] + RANKS[Math.max(row, col)] + (row === col ? '' : col > row ? 's' : 'o')),
)
const toHands = (action, frequencies) =>
  Object.fromEntries(
    frequencies.map((frequency, i) => {
      const fold = Number((100 - frequency).toFixed(1))
      return [HANDS[i], { ...(frequency > 0 && { [action]: frequency }), ...(fold > 0 && { fold }) }]
    }),
  )

const ranges = solutions.flatMap(({ stack, push, call }) => [
  { scenario: { situation: 'push-fold', position: 'SB', stack }, hands: toHands('allin', push) },
  { scenario: { situation: 'facing-allin', position: 'BB', versus: 'SB', stack }, hands: toHands('call', call) },
])

const meta = {
  schemaVersion: 2,
  id: 'mtt-hu-pushfold',
  name: 'MTT Heads-Up Push/Fold',
  format: 'mtt-hu',
  source: {
    kind: 'solver',
    label: 'Calculado pelo motor do app',
    note: 'All-in ou fold com 2 jogadores e stacks iguais. O SB é também o botão. Não considera raise menor, limp nem ICM.',
    solution: {
      source: 'Cálculo próprio do projeto',
      solver: 'engine 0.1.0',
      method: `CFR, ${rounds.toLocaleString('pt-BR')} rodadas, sobre 169 classes de mão. Equity exata, com as cartas de um mudando a chance das do outro. Frequências publicadas com 0,1% de resolução, e o erro é medido sobre elas.`,
      game: 'mtt',
      players: 2,
      stacks: solutions.map(({ stack }) => stack),
      ante: { type: 'big-blind', amount: 1 },
      raiseSizes: 'Só all-in',
      model: 'chip-ev',
      accuracy: 'Melhor resposta exata de cada jogador, no pior dos stacks',
      exploitability: rounded,
      exact: true,
      solvedAt: date,
      license: 'Dados próprios do projeto',
      original: { file: 'solucao-hu.json', sha256: createHash('sha256').update(text).digest('hex') },
      // Passa a true quando a fase 5 comparar com CFR+ e o erro ficar abaixo do limite.
      checked: false,
    },
  },
}
const head = JSON.stringify(meta, null, 2).replace(/\n}$/, '')
const lines = ranges.map((range) => `    ${JSON.stringify(range)}`).join(',\n')
writeFileSync(new URL('../src/data/solver/pushfold-hu.json', import.meta.url), `${head},\n  "ranges": [\n${lines}\n  ]\n}\n`)
console.log(`${ranges.length} ranges, exploitability máxima de ${exploitability} BB por mão`)
